import { readFileSync } from 'node:fs';
import { Pool, type FieldDef, type PoolClient, type QueryResult as PgQueryResult } from 'pg';
import Cursor from 'pg-cursor';
import type {
  ConnectionProfile,
  DbActivityParams,
  DbActivityResult,
  DbActivitySession,
  DbCatalog,
  DbColumn,
  DbSearchHit,
  DbSearchParams,
  DbSearchResult,
  DbTable,
  DdlResult,
  EditPreview,
  EditRequest,
  EditResult,
  ExecuteParams,
  FetchMoreParams,
  QueryColumn,
  QueryResponse,
  QueryResult,
  TableDataParams,
  TableDataResult,
  ValueLookupParams,
} from '@lattice/protocol';
import { quoteIdent, qualifiedName, splitSqlStatements } from '@lattice/protocol';

const RAW_TYPES = {
  getTypeParser(oid: number) {
    if (oid === 16) return (value: string) => value === 't';
    if (oid === 17) return (value: string) => value;
    return (value: string) => value;
  },
};

const OID_NAMES: Record<number, string> = {
  16: 'bool',
  17: 'bytea',
  18: 'char',
  19: 'name',
  20: 'int8',
  21: 'int2',
  23: 'int4',
  25: 'text',
  26: 'oid',
  114: 'json',
  142: 'xml',
  194: 'pg_node_tree',
  600: 'point',
  650: 'cidr',
  700: 'float4',
  701: 'float8',
  790: 'money',
  829: 'macaddr',
  869: 'inet',
  1042: 'bpchar',
  1043: 'varchar',
  1082: 'date',
  1083: 'time',
  1114: 'timestamp',
  1184: 'timestamptz',
  1186: 'interval',
  1266: 'timetz',
  1700: 'numeric',
  2950: 'uuid',
  3802: 'jsonb',
  3904: 'int4range',
  3906: 'numrange',
  3908: 'tsrange',
  3910: 'tstzrange',
  3912: 'daterange',
};

interface Session {
  mode: 'auto' | 'manual';
  client?: PoolClient;
  txOpen: boolean;
  busy: boolean;
  pid?: number;
}

interface OpenResult {
  resultId: string;
  sessionId: string;
  statement: string;
  cursor: Cursor;
  client: PoolClient;
  ownsClient: boolean;
  fields: FieldDef[];
  buffer: unknown[][];
  startedAt: number;
}

export class PgService {
  readonly pool: Pool;
  private readonly openResults = new Map<string, OpenResult>();
  private readonly sessions = new Map<string, Session>();

  constructor(
    readonly profile: ConnectionProfile,
    password?: string,
  ) {
    const ssl = sslOptions(profile);
    this.pool = new Pool({
      host: profile.host,
      port: profile.port,
      database: profile.database || 'postgres',
      user: profile.user || undefined,
      password: password || undefined,
      ssl,
      max: 8,
      connectionTimeoutMillis: profile.connectTimeoutMs ?? 10_000,
      application_name: 'Lattice',
      ...(profile.readOnly ? { options: '-c default_transaction_read_only=on' } : {}),
    });
    this.pool.on('error', () => undefined);
  }

  async connect(): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('select 1');
    } finally {
      client.release();
    }
  }

  async catalog(): Promise<DbCatalog> {
    const [meta, databases, schemas, tables, columns, functions] = await Promise.all([
      this.pool.query('select current_database() as database, current_user as "user", version() as version'),
      this.pool.query(
        'select datname from pg_database where datallowconn and not datistemplate order by datname',
      ),
      this.pool.query(
        "select nspname from pg_namespace where nspname !~ '^pg_' and nspname <> 'information_schema' order by nspname",
      ),
      this.pool.query(`
        select n.nspname as schema, c.relname as name,
          case c.relkind
            when 'r' then 'table'
            when 'p' then 'partitioned-table'
            when 'v' then 'view'
            when 'm' then 'materialized-view'
            when 'f' then 'foreign-table'
            else 'table' end as kind,
          greatest(c.reltuples, 0)::bigint as row_estimate,
          obj_description(c.oid, 'pg_class') as comment
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where c.relkind in ('r','p','v','m','f')
          and n.nspname !~ '^pg_'
          and n.nspname <> 'information_schema'
        order by n.nspname, c.relname
      `),
      this.pool.query(`
        select n.nspname as schema, c.relname as table_name, a.attname as name,
          format_type(a.atttypid, a.atttypmod) as data_type,
          not a.attnotnull as nullable,
          pg_get_expr(d.adbin, d.adrelid) as default_value,
          a.attnum as ordinal,
          exists(
            select 1 from pg_index i
            where i.indrelid = c.oid and i.indisprimary and a.attnum = any(i.indkey)
          ) as is_primary_key,
          exists(
            select 1 from pg_constraint fk
            where fk.conrelid = c.oid and fk.contype = 'f' and a.attnum = any(fk.conkey)
          ) as is_foreign_key,
          (select json_build_object('schema', fn.nspname, 'table', fc.relname, 'column', fa.attname)
             from pg_constraint fk
             join pg_class fc on fc.oid = fk.confrelid
             join pg_namespace fn on fn.oid = fc.relnamespace
             join pg_attribute fa on fa.attrelid = fk.confrelid and fa.attnum = fk.confkey[1]
            where fk.conrelid = c.oid and fk.contype = 'f' and fk.conkey[1] = a.attnum
              and array_length(fk.conkey, 1) = 1 and array_length(fk.confkey, 1) = 1
            limit 1) as reference,
          col_description(c.oid, a.attnum) as comment
        from pg_attribute a
        join pg_class c on c.oid = a.attrelid
        join pg_namespace n on n.oid = c.relnamespace
        left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
        where a.attnum > 0 and not a.attisdropped
          and c.relkind in ('r','p','v','m','f')
          and n.nspname !~ '^pg_'
          and n.nspname <> 'information_schema'
        order by n.nspname, c.relname, a.attnum
      `),
      this.pool.query(`
        select n.nspname as schema, p.proname as name,
          pg_get_function_identity_arguments(p.oid) as signature,
          case p.prokind when 'f' then 'function' when 'p' then 'procedure'
            when 'a' then 'aggregate' when 'w' then 'window' else 'function' end as kind
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
        order by n.nspname, p.proname
      `),
    ]);

    const tableMap = new Map<string, DbTable>();
    for (const row of tables.rows as {
      schema: string;
      name: string;
      kind: DbTable['kind'];
      row_estimate: string;
      comment: string | null;
    }[]) {
      tableMap.set(`${row.schema}.${row.name}`, {
        schema: row.schema,
        name: row.name,
        kind: row.kind,
        columns: [],
        rowEstimate: Number(row.row_estimate ?? 0),
        comment: row.comment ?? undefined,
      });
    }

    for (const row of columns.rows as {
      schema: string;
      table_name: string;
      name: string;
      data_type: string;
      nullable: boolean;
      default_value: string | null;
      ordinal: number;
      is_primary_key: boolean;
      is_foreign_key: boolean;
      reference: { schema: string; table: string; column: string } | string | null;
      comment: string | null;
    }[]) {
      const table = tableMap.get(`${row.schema}.${row.table_name}`);
      if (!table) continue;
      table.columns.push({
        name: row.name,
        dataType: row.data_type,
        nullable: row.nullable,
        defaultValue: row.default_value ?? undefined,
        isPrimaryKey: row.is_primary_key,
        isForeignKey: row.is_foreign_key,
        references: parseReference(row.reference),
        ordinal: row.ordinal,
        comment: row.comment ?? undefined,
      });
    }

    const functionsBySchema = new Map<string, DbCatalog['schemas'][number]['functions']>();
    for (const row of functions.rows as { schema: string; name: string; signature: string; kind: string }[]) {
      const list = functionsBySchema.get(row.schema) ?? [];
      list.push({ schema: row.schema, name: row.name, signature: row.signature, kind: row.kind });
      functionsBySchema.set(row.schema, list);
    }

    const schemaNames = new Set<string>([
      ...(schemas.rows as { nspname: string }[]).map((row) => row.nspname),
      ...[...tableMap.values()].map((table) => table.schema),
      ...functionsBySchema.keys(),
    ]);

    return {
      database: String(meta.rows[0]?.database ?? this.profile.database ?? ''),
      serverVersion: String(meta.rows[0]?.version ?? ''),
      currentUser: String(meta.rows[0]?.user ?? ''),
      databases: (databases.rows as { datname: string }[]).map((row) => row.datname),
      schemas: [...schemaNames].sort().map((name) => ({
        name,
        tables: [...tableMap.values()]
          .filter((table) => table.schema === name)
          .sort((a, b) => a.name.localeCompare(b.name)),
        functions: (functionsBySchema.get(name) ?? []).sort((a, b) => a.name.localeCompare(b.name)),
      })),
    };
  }

  async execute(params: ExecuteParams): Promise<QueryResponse> {
    const statements = splitSqlStatements(params.sql);
    if (statements.length === 0) throw new Error('There is no statement to execute.');
    const session = this.session(params.sessionId);
    if (session.busy) throw new Error('A query is already running in this console.');
    const mode = params.mode ?? 'auto';
    await this.prepareMode(session, mode);
    await this.closeSessionResults(session, params.sessionId);

    session.busy = true;
    const started = Date.now();
    const results: QueryResult[] = [];
    try {
      if (statements.length === 1 && isSimpleSelect(statements[0]!.text)) {
        results.push(await this.executeCursor(session, params, statements[0]!.text));
      } else {
        results.push(...(await this.executeBatch(session, statements, params.maxRows ?? 500)));
      }
      return {
        results,
        durationMs: Date.now() - started,
        transactionOpen: mode === 'manual' && session.txOpen,
      };
    } finally {
      session.busy = false;
    }
  }

  async fetchMore(params: FetchMoreParams): Promise<QueryResult> {
    const open = this.openResults.get(params.resultId);
    if (!open) throw new Error('This result set is no longer open. Run the query again.');
    const count = params.rows ?? 500;
    const started = Date.now();
    try {
      const { rows } = await readCursor(open.cursor, count + 1);
      const combined = [...open.buffer, ...rows];
      const more = combined.length > count;
      const visible = more ? combined.slice(0, count) : combined;
      open.buffer = more ? combined.slice(count) : [];
      open.startedAt = started;
      if (!more) this.closeOpenResult(params.resultId, false);
      return {
        statement: open.statement,
        columns: columnsFromFields(open.fields),
        rows: visible.map(normalizeRow),
        rowCount: visible.length,
        command: 'SELECT',
        durationMs: Date.now() - started,
        notices: [],
        truncated: more,
        resultId: more ? params.resultId : undefined,
      };
    } catch (error) {
      this.closeOpenResult(params.resultId, true);
      throw error;
    }
  }

  closeResult(resultId: string): void {
    this.closeOpenResult(resultId, false);
  }

  async cancel(sessionId: string): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session?.pid) return false;
    await this.pool.query('select pg_cancel_backend($1)', [session.pid]);
    return true;
  }

  async commit(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session?.client || !session.txOpen) return;
    await session.client.query('COMMIT');
    session.txOpen = false;
  }

  async rollback(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session?.client || !session.txOpen) return;
    await session.client.query('ROLLBACK');
    session.txOpen = false;
  }

  async values(params: ValueLookupParams): Promise<string[]> {
    const result = await this.pool.query(
      `select distinct ${quoteIdent(params.column)}::text as value
         from ${quoteIdent(params.schema)}.${quoteIdent(params.table)}
        where ${quoteIdent(params.column)} is not null
        order by 1
        limit $1`,
      [Math.max(1, Math.min(params.limit ?? 200, 1000))],
    );
    return (result.rows as { value: string }[]).map((row) => row.value);
  }

  /**
   * Substring search across the text-ish columns of every user table. Each
   * table is one `ilike` query over `to_jsonb(row)`, which keeps the scan cheap
   * and lets the caller show the matching row without knowing its shape.
   */
  async search(params: DbSearchParams): Promise<DbSearchResult> {
    const started = Date.now();
    const needle = params.query.trim();
    const limitPerTable = Math.max(1, Math.min(params.limitPerTable ?? 3, 20));
    const maxTables = Math.max(1, Math.min(params.maxTables ?? 120, 500));
    const schemas = params.schemas?.length ? params.schemas : null;
    if (needle.length < 2) {
      return { hits: [], tablesScanned: 0, tablesTotal: 0, truncated: false, durationMs: 0 };
    }

    const schemaFilter = schemas ? 'and n.nspname = any($1::text[])' : '';
    const metaArgs = schemas ? [schemas] : [];
    const [columns, keys] = await Promise.all([
      this.pool.query<{ schema: string; table: string; column: string }>(
        `select n.nspname as schema, c.relname as table, a.attname as column
         from pg_attribute a
         join pg_class c on c.oid = a.attrelid
         join pg_namespace n on n.oid = c.relnamespace
         where c.relkind in ('r','p','v','m')
           and a.attnum > 0 and not a.attisdropped
           and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
           and a.atttypid::regtype::text in
             ('text','character varying','character','citext','name','uuid','jsonb','json')
           ${schemaFilter}
         order by n.nspname, c.relname, a.attnum`,
        metaArgs,
      ),
      this.pool.query<{ schema: string; table: string; column: string }>(
        `select n.nspname as schema, c.relname as table, a.attname as column
         from pg_index i
         join pg_class c on c.oid = i.indrelid
         join pg_namespace n on n.oid = c.relnamespace
         join pg_attribute a on a.attrelid = c.oid and a.attnum = any(i.indkey)
         where i.indisprimary
           and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
           ${schemaFilter}
         order by n.nspname, c.relname, a.attnum`,
        metaArgs,
      ),
    ]);

    const primaryKeys = groupByTable(keys.rows);
    // Eight text columns per table are enough to spot a row; wider tables would
    // only make each scan query longer.
    const tables = groupByTable(columns.rows, 8);
    const pattern = `%${needle.replace(/[\\%_]/g, (match) => `\\${match}`)}%`;
    // Catalog order, as the user sees it in the tree: a hit in the big table is
    // not starved by the hit cap the way a smallest-first order would starve it.
    const queue = [...tables.entries()].slice(0, maxTables);
    const hits: DbSearchHit[] = [];
    let scanned = 0;
    let truncated = tables.size > maxTables;
    let spent = false;

    const scanTable = async ([qualified, searchColumns]: [string, string[]]): Promise<void> => {
      if (spent || Date.now() - started > 6000 || hits.length >= 80) {
        spent = true;
        return;
      }
      const separator = qualified.indexOf('.');
      const schema = qualified.slice(0, separator);
      const table = qualified.slice(separator + 1);
      const where = searchColumns
        .map((column) => `t.${quoteIdent(column)}::text ilike $1 escape '\\'`)
        .join(' or ');
      // Acquiring a pooled client can block for connectTimeoutMs when the console
      // holds every connection; the search budget has to cover that wait too.
      const remaining = Math.max(0, 6_000 - (Date.now() - started));
      const pending = this.pool.connect();
      const client = await Promise.race([
        pending,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), remaining)),
      ]).catch(() => null);
      if (!client) {
        // Give the late client back instead of leaking it.
        void pending.then((late) => late.release()).catch(() => undefined);
        spent = true;
        truncated = true;
        return;
      }
      try {
        // A 2M-row table with a jsonb cast takes seconds, so each scan runs in
        // its own transaction whose timeout is what is left of the budget: the
        // big table is still scanned, and the total stays bounded.
        await client.query('begin');
        await client.query(`set local statement_timeout = ${Math.max(250, 6_000 - (Date.now() - started))}`);
        const result = await client.query<{ row: Record<string, unknown> }>(
          `select to_jsonb(t) as row from ${qualifiedName(schema, table)} t where ${where} limit ${limitPerTable}`,
          [pattern],
        );
        await client.query('commit');
        scanned++;
        const keyColumns = primaryKeys.get(qualified) ?? [];
        for (const record of result.rows) {
          const row = record.row ?? {};
          const matched = searchColumns.find((column) => {
            const value = row[column];
            const text =
              typeof value === 'string'
                ? value
                : value === null || value === undefined
                  ? ''
                  : JSON.stringify(value);
            return text.toLowerCase().includes(needle.toLowerCase());
          });
          if (!matched) continue;
          const key: Record<string, string> = {};
          for (const column of keyColumns) {
            const value = row[column];
            if (value !== null && value !== undefined) key[column] = String(value);
          }
          hits.push({
            schema,
            table,
            column: matched,
            key: Object.keys(key).length > 0 ? key : null,
            preview: Object.entries(row)
              .slice(0, 24)
              .map(([column, value]) => ({
                column,
                value:
                  value === null || value === undefined
                    ? null
                    : typeof value === 'object'
                      ? JSON.stringify(value).slice(0, 240)
                      : String(value).slice(0, 240),
              })),
          });
        }
      } catch (error) {
        // A table that ran over its statement timeout was only partly scanned,
        // so the result is partial even though no hits were lost.
        if ((error as { code?: string }).code === '57014') truncated = true;
        // Views without permissions and dropped tables are skipped silently.
        await client.query('rollback').catch(() => undefined);
      } finally {
        client.release();
      }
    };

    // Several scans in flight: a jsonb cast over a huge table no longer holds
    // the whole search, and small tables finish while it runs.
    const workers = Array.from({ length: Math.min(6, queue.length) }, async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        await scanTable(next);
      }
    });
    await Promise.all(workers);

    return {
      hits,
      tablesScanned: scanned,
      tablesTotal: tables.size,
      truncated: truncated || spent,
      durationMs: Date.now() - started,
    };
  }

  /** Live backends from `pg_stat_activity`, newest activity first. */
  async activity(params: DbActivityParams): Promise<DbActivityResult> {
    const started = Date.now();
    const [sessions, own] = await Promise.all([
      this.pool.query<{
        pid: number;
        user: string;
        database: string;
        application: string;
        client: string;
        state: string;
        query: string;
        duration_ms: string | null;
        wait_event: string | null;
        backend_type: string;
      }>(
        `select pid,
           coalesce(usename, '') as "user",
           coalesce(datname, '') as database,
           coalesce(application_name, '') as application,
           coalesce(host(client_addr) || coalesce(':' || client_port::text, ''), 'local') as client,
           coalesce(state, '') as state,
           coalesce(query, '') as query,
           extract(epoch from (clock_timestamp() - query_start)) * 1000 as duration_ms,
           nullif(concat_ws(' ', wait_event_type, wait_event), '') as wait_event,
           coalesce(backend_type, 'client backend') as backend_type
         from pg_stat_activity
         where ($1::boolean or state is distinct from 'idle')
         order by query_start desc nulls last, pid`,
        [params.includeIdle === true],
      ),
      this.pool.query<{ name: string }>("select current_setting('application_name') as name"),
    ]);

    const list: DbActivitySession[] = sessions.rows.map((row) => ({
      pid: Number(row.pid),
      user: row.user,
      database: row.database,
      application: row.application,
      client: row.client,
      state: row.state,
      query: row.query,
      durationMs: row.duration_ms === null ? null : Math.round(Number(row.duration_ms)),
      waitEvent: row.wait_event,
      backendType: row.backend_type,
    }));

    return {
      sessions: list,
      ownApplication: String(own.rows[0]?.name ?? 'Lattice'),
      durationMs: Date.now() - started,
    };
  }

  /** Cancel (default) or terminate another backend; refuses its own pid. */
  async cancelSession(pid: number, terminate = false): Promise<{ ok: boolean; message: string }> {
    if (!Number.isInteger(pid) || pid <= 0) return { ok: false, message: 'Invalid backend pid.' };
    const target = await this.pool.query<{ application: string }>(
      "select coalesce(application_name, '') as application from pg_stat_activity where pid = $1",
      [pid],
    );
    if (target.rows.length === 0) {
      return { ok: false, message: `Backend ${pid} is no longer running.` };
    }
    if (target.rows[0]?.application === 'Lattice') {
      return { ok: false, message: 'The tool window does not cancel its own connections.' };
    }
    const fn = terminate ? 'pg_terminate_backend' : 'pg_cancel_backend';
    const result = await this.pool.query<{ ok: boolean }>(`select ${fn}($1) as ok`, [pid]);
    const ok = result.rows[0]?.ok === true;
    return {
      ok,
      message: ok
        ? `Backend ${pid} ${terminate ? 'terminated' : 'cancelled'}.`
        : `Backend ${pid} did not accept the signal; it may have finished already.`,
    };
  }

  async tableData(params: TableDataParams): Promise<TableDataResult> {
    const meta = await this.tableMetaCached(params.schema, params.table);
    const limit = Math.max(1, Math.min(params.limit ?? 200, 5000));
    const offset = Math.max(0, params.offset ?? 0);
    const columns = new Set(meta.columns.map((column) => column.name));
    const args: (string | number)[] = [];
    const filters: string[] = [];
    for (const filter of params.filters ?? []) {
      if (!columns.has(filter.column)) continue;
      const column = quoteIdent(filter.column);
      if (filter.op === 'isnull') filters.push(`${column} is null`);
      else if (filter.op === 'notnull') filters.push(`${column} is not null`);
      else {
        const operators: Record<string, string> = {
          eq: '=',
          neq: '<>',
          lt: '<',
          lte: '<=',
          gt: '>',
          gte: '>=',
          like: 'like',
          ilike: 'ilike',
        };
        args.push(filter.value ?? '');
        filters.push(`${column} ${operators[filter.op] ?? '='} $${args.length}`);
      }
    }
    const order = (params.orderBy ?? [])
      .filter((item) => columns.has(item.column))
      .map((item) => `${quoteIdent(item.column)} ${item.direction === 'desc' ? 'desc' : 'asc'}`)
      .join(', ');
    args.push(limit + 1);
    const limitParam = args.length;
    args.push(offset);
    const offsetParam = args.length;

    const text = `select * from ${qualifiedName(params.schema, params.table)}${filters.length ? ` where ${filters.join(' and ')}` : ''}${order ? ` order by ${order}` : ''} limit $${limitParam} offset $${offsetParam}`;
    const result = await this.pool.query({
      text,
      values: args,
      rowMode: 'array',
      types: RAW_TYPES as never,
    });
    const truncated = result.rows.length > limit;
    const rows = (truncated ? result.rows.slice(0, limit) : result.rows) as unknown[][];
    const fields = result.fields;
    const pkColumns = meta.columns.filter((column) => column.isPrimaryKey).map((column) => column.name);
    const pkIndexes = pkColumns.map((name) => fields.findIndex((field) => field.name === name));
    const queryColumns: QueryColumn[] = columnsFromFields(fields).map((column) => {
      const source = meta.columns.find((item) => item.name === column.name);
      return {
        ...column,
        dataType: source?.dataType ?? column.dataType,
        nullable: source?.nullable,
        table: params.table,
        schema: params.schema,
        primaryKey: source?.isPrimaryKey,
      };
    });

    return {
      statement: text,
      columns: queryColumns,
      rows: rows.map(normalizeRow),
      rowCount: rows.length,
      command: 'SELECT',
      durationMs: 0,
      notices: [],
      truncated,
      schema: params.schema,
      table: params.table,
      rowIds: rows.map((row) =>
        pkColumns.length > 0 && pkIndexes.every((index) => index >= 0)
          ? JSON.stringify(pkIndexes.map((index) => normalizeCell(row[index])))
          : null,
      ),
      pkColumns,
      editable: pkColumns.length > 0 && !this.profile.readOnly,
      limit,
      offset,
    };
  }

  async previewEdits(params: EditRequest): Promise<EditPreview> {
    const meta = await this.tableMetaCached(params.schema, params.table);
    const statements = this.buildEditStatements(meta, params);
    return {
      statements,
      warning:
        params.pkColumns.length === 0 ? 'This table has no primary key; editing is disabled.' : undefined,
    };
  }

  async submitEdits(params: EditRequest): Promise<EditResult> {
    if (this.profile.readOnly) throw new Error('This connection is read-only.');
    const meta = await this.tableMetaCached(params.schema, params.table);
    if (meta.pkColumns.length === 0)
      throw new Error('This table has no primary key, so rows cannot be edited safely.');
    const statements = this.buildEditStatements(meta, params);
    const client = await this.pool.connect();
    let updated = 0;
    let inserted = 0;
    let deleted = 0;
    const started = Date.now();
    try {
      await client.query('BEGIN');
      for (const statement of statements) {
        const result = await client.query(statement.sql, statement.params);
        if (/^\s*update/i.test(statement.sql)) updated += result.rowCount ?? 0;
        else if (/^\s*insert/i.test(statement.sql)) inserted += result.rowCount ?? 0;
        else deleted += result.rowCount ?? 0;
      }
      await client.query('COMMIT');
      return { updated, inserted, deleted, durationMs: Date.now() - started };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async ddl(schema: string, table: string): Promise<DdlResult> {
    const meta = await this.tableMeta(schema, table);
    if (meta.kind === 'view' || meta.kind === 'materialized-view') {
      const definition = await this.pool.query('select pg_get_viewdef($1::regclass, true) as definition', [
        qualifiedName(schema, table),
      ]);
      return { sql: String(definition.rows[0]?.definition ?? ''), generated: true };
    }

    const constraints = await this.pool.query<{ conname: string; def: string }>(
      `select conname, pg_get_constraintdef(oid) as def
       from pg_constraint
       where conrelid = to_regclass($1)
       order by case contype when 'p' then 0 when 'u' then 1 when 'f' then 2 else 3 end, conname`,
      [qualifiedName(schema, table)],
    );
    const indexes = await this.pool.query<{ def: string }>(
      `select pg_get_indexdef(i.indexrelid) as def
       from pg_index i
       where i.indrelid = to_regclass($1) and not i.indisprimary`,
      [qualifiedName(schema, table)],
    );

    const lines = meta.columns.map((column) => {
      let line = `${quoteIdent(column.name)} ${column.dataType}`;
      if (column.defaultValue) line += ` default ${column.defaultValue}`;
      if (!column.nullable) line += ' not null';
      return `  ${line}`;
    });
    for (const constraint of constraints.rows) {
      lines.push(`  constraint ${quoteIdent(constraint.conname)} ${constraint.def}`);
    }
    const sql = [
      `-- Generated by Lattice from the live catalog.`,
      `create table ${qualifiedName(schema, table)} (`,
      lines.join(',\n'),
      ');',
      ...indexes.rows.map((index) => `${index.def};`),
    ].join('\n');
    return { sql, generated: true };
  }

  async dispose(): Promise<void> {
    for (const resultId of [...this.openResults.keys()]) this.closeOpenResult(resultId, true);
    for (const session of this.sessions.values()) {
      if (session.client) {
        if (session.txOpen) await session.client.query('ROLLBACK').catch(() => undefined);
        session.client.release();
        session.client = undefined;
      }
    }
    this.sessions.clear();
    await this.pool.end().catch(() => undefined);
  }

  private session(id: string): Session {
    let session = this.sessions.get(id);
    if (!session) {
      session = { mode: 'auto', txOpen: false, busy: false };
      this.sessions.set(id, session);
    }
    return session;
  }

  private async prepareMode(session: Session, mode: 'auto' | 'manual'): Promise<void> {
    if (session.mode !== mode) {
      if (session.client) {
        if (session.txOpen) await session.client.query('COMMIT').catch(() => undefined);
        session.client.release();
        session.client = undefined;
        session.txOpen = false;
      }
      session.mode = mode;
    }
    if (mode === 'manual' && !session.client) {
      session.client = await this.pool.connect();
      await session.client.query('BEGIN');
      session.txOpen = true;
    }
  }

  private async executeCursor(
    session: Session,
    params: ExecuteParams,
    statement: string,
  ): Promise<QueryResult> {
    const client = session.client ?? (await this.pool.connect());
    const ownsClient = !session.client;
    const notices: string[] = [];
    const noticeHandler = (notice: { message?: string }) => notices.push(notice.message ?? '');
    client.on('notice', noticeHandler);
    const started = Date.now();
    let cursor: Cursor | undefined;
    try {
      const pid = await client.query('select pg_backend_pid() as pid');
      session.pid = Number(pid.rows[0]?.pid ?? 0);
      cursor = client.query(
        new Cursor(statement, [], { rowMode: 'array', types: RAW_TYPES }) as never,
      ) as unknown as Cursor;
      const maxRows = params.maxRows ?? 500;
      const { rows, result } = await readCursor(cursor, maxRows + 1);
      const truncated = rows.length > maxRows;
      const visible = truncated ? rows.slice(0, maxRows) : rows;
      const resultId = truncated ? `r_${crypto.randomUUID()}` : undefined;
      if (resultId) {
        this.openResults.set(resultId, {
          resultId,
          sessionId: params.sessionId,
          statement,
          cursor,
          client,
          ownsClient,
          fields: result.fields,
          buffer: rows.slice(maxRows),
          startedAt: started,
        });
      } else {
        await closeCursor(cursor);
        if (ownsClient) client.release();
      }
      return {
        statement,
        columns: columnsFromFields(result.fields),
        rows: visible.map(normalizeRow),
        rowCount: visible.length,
        command: 'SELECT',
        durationMs: Date.now() - started,
        notices,
        truncated,
        resultId,
      };
    } catch (error) {
      if (cursor) await closeCursor(cursor).catch(() => undefined);
      if (ownsClient) client.release();
      throw error;
    } finally {
      client.removeListener('notice', noticeHandler);
    }
  }

  private async executeBatch(
    session: Session,
    statements: { text: string }[],
    maxRows: number,
  ): Promise<QueryResult[]> {
    const client = session.client ?? (await this.pool.connect());
    const ownsClient = !session.client;
    const notices: string[] = [];
    const noticeHandler = (notice: { message?: string }) => notices.push(notice.message ?? '');
    client.on('notice', noticeHandler);
    try {
      const pid = await client.query('select pg_backend_pid() as pid');
      session.pid = Number(pid.rows[0]?.pid ?? 0);
      const results: QueryResult[] = [];
      for (const statement of statements) {
        const started = Date.now();
        const result: PgQueryResult = await client.query({
          text: statement.text,
          rowMode: 'array',
          types: RAW_TYPES as never,
        });
        const rows = (result.rows as unknown[][]).slice(0, maxRows);
        results.push({
          statement: statement.text,
          columns: columnsFromFields(result.fields),
          rows: rows.map(normalizeRow),
          rowCount: result.rowCount ?? rows.length,
          command: result.command ?? '',
          durationMs: Date.now() - started,
          notices: [...notices],
          truncated: result.rows.length > maxRows,
        });
      }
      return results;
    } finally {
      client.removeListener('notice', noticeHandler);
      if (ownsClient) client.release();
    }
  }

  private closeOpenResult(resultId: string, releaseOnly: boolean): void {
    const open = this.openResults.get(resultId);
    if (!open) return;
    this.openResults.delete(resultId);
    void closeCursor(open.cursor).finally(() => {
      if (open.ownsClient) open.client.release();
    });
    if (releaseOnly) {
      // Closing the cursor is enough; the client is released when the portal closes.
    }
  }

  private async closeSessionResults(session: Session, sessionId: string): Promise<void> {
    for (const [resultId, open] of this.openResults) {
      if (open.sessionId !== sessionId) continue;
      this.openResults.delete(resultId);
      await closeCursor(open.cursor).catch(() => undefined);
      if (open.ownsClient && open.client !== session.client) open.client.release();
    }
  }

  /** Table metadata is stable for a moment; a page turn should not re-read it. */
  private readonly metaCache = new Map<
    string,
    { at: number; value: Promise<Awaited<ReturnType<PgService['tableMeta']>>> }
  >();

  private tableMetaCached(schema: string, table: string) {
    const key = `${schema}.${table}`;
    const hit = this.metaCache.get(key);
    if (hit && Date.now() - hit.at < 5_000) return hit.value;
    const value = this.tableMeta(schema, table);
    this.metaCache.set(key, { at: Date.now(), value });
    // A failed read must not be cached, or every retry replays the same error.
    value.catch(() => this.metaCache.delete(key));
    if (this.metaCache.size > 200) this.metaCache.delete(this.metaCache.keys().next().value!);
    return value;
  }

  private async tableMeta(schema: string, table: string) {
    const qualified = qualifiedName(schema, table);
    const tableRow = await this.pool.query<{ kind: DbTable['kind']; comment: string | null }>(
      `select case c.relkind when 'r' then 'table' when 'p' then 'partitioned-table'
         when 'v' then 'view' when 'm' then 'materialized-view' when 'f' then 'foreign-table'
         else 'table' end as kind,
         obj_description(c.oid, 'pg_class') as comment
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = $1 and c.relname = $2`,
      [schema, table],
    );
    if (tableRow.rows.length === 0) throw new Error(`Table ${schema}.${table} was not found.`);
    const columns = await this.pool.query<DbColumn>(
      `select a.attname as name,
        format_type(a.atttypid, a.atttypmod) as "dataType",
        not a.attnotnull as nullable,
        pg_get_expr(d.adbin, d.adrelid) as "defaultValue",
        a.attnum as ordinal,
        exists(select 1 from pg_index i where i.indrelid = c.oid and i.indisprimary and a.attnum = any(i.indkey)) as "isPrimaryKey",
        exists(select 1 from pg_constraint fk where fk.conrelid = c.oid and fk.contype = 'f' and a.attnum = any(fk.conkey)) as "isForeignKey",
        col_description(c.oid, a.attnum) as comment
      from pg_attribute a
      join pg_class c on c.oid = a.attrelid
      join pg_namespace n on n.oid = c.relnamespace
      left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
      where n.nspname = $1 and c.relname = $2 and a.attnum > 0 and not a.attisdropped
      order by a.attnum`,
      [schema, table],
    );
    return {
      schema,
      table,
      kind: tableRow.rows[0]!.kind,
      comment: tableRow.rows[0]!.comment ?? undefined,
      columns: columns.rows.map((column) => ({
        ...column,
        ordinal: Number(column.ordinal),
      })),
      pkColumns: columns.rows.filter((column) => column.isPrimaryKey).map((column) => column.name),
      qualified,
    };
  }

  private buildEditStatements(
    meta: Awaited<ReturnType<PgService['tableMeta']>>,
    params: EditRequest,
  ): EditPreview['statements'] {
    if (meta.kind !== 'table' && meta.kind !== 'partitioned-table') {
      throw new Error('This object is not editable.');
    }
    const columnNames = new Set(meta.columns.map((column) => column.name));
    const pkColumns = meta.pkColumns;
    const statements: EditPreview['statements'] = [];

    for (const edit of params.edits) {
      if (edit.kind === 'update') {
        const changes = Object.entries(edit.changes ?? {});
        if (changes.length === 0) continue;
        const paramsList: (string | null)[] = [];
        const set = changes.map(([column, value]) => {
          if (!columnNames.has(column)) throw new Error(`Unknown column: ${column}`);
          paramsList.push(value);
          return `${quoteIdent(column)} = $${paramsList.length}`;
        });
        const key = keyPredicate(edit.rowId, pkColumns, paramsList.length + 1);
        statements.push({
          sql: `update ${meta.qualified} set ${set.join(', ')} where ${key.where}`,
          params: [...paramsList, ...key.params],
        });
      } else if (edit.kind === 'insert') {
        const values = edit.values ?? {};
        const columns = Object.keys(values).filter((column) => columnNames.has(column));
        if (columns.length === 0) continue;
        const paramsList = columns.map((column) => values[column] ?? null);
        statements.push({
          sql: `insert into ${meta.qualified} (${columns.map(quoteIdent).join(', ')}) values (${columns.map((_, index) => `$${index + 1}`).join(', ')})`,
          params: paramsList,
        });
      } else if (edit.kind === 'delete') {
        const key = keyPredicate(edit.rowId, pkColumns);
        statements.push({
          sql: `delete from ${meta.qualified} where ${key.where}`,
          params: key.params,
        });
      }
    }
    return statements;
  }
}

function parseReference(
  value: { schema: string; table: string; column: string } | string | null,
): { schema: string; table: string; column: string } | undefined {
  if (!value) return undefined;
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    if (parsed && typeof parsed === 'object' && parsed.schema && parsed.table && parsed.column) {
      return { schema: String(parsed.schema), table: String(parsed.table), column: String(parsed.column) };
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function isSimpleSelect(sql: string): boolean {
  return /^\s*select\b/i.test(sql);
}

function sslOptions(profile: ConnectionProfile): false | { rejectUnauthorized: boolean; ca?: Buffer } {
  if (!profile.ssl || profile.ssl === 'disable') return false;
  let ca: Buffer | undefined;
  if (profile.sslCaPath) {
    try {
      ca = readFileSync(profile.sslCaPath);
    } catch {
      throw new Error(`Could not read the CA certificate at ${profile.sslCaPath}.`);
    }
  }
  return { rejectUnauthorized: profile.ssl === 'verify-full', ca };
}

function columnsFromFields(fields: FieldDef[]): QueryColumn[] {
  return fields.map((field) => ({
    name: field.name,
    dataType: OID_NAMES[field.dataTypeID] ?? `oid ${field.dataTypeID}`,
    typeOid: field.dataTypeID,
  }));
}

function normalizeRow(row: unknown[]): (string | null)[] {
  return row.map((value) => normalizeCell(value));
}

function normalizeCell(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (Buffer.isBuffer(value)) return `\\x${value.toString('hex')}`;
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number' || typeof value === 'bigint') return String(value);
  if (value instanceof Date) return value.toISOString();
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function readCursor(cursor: Cursor, count: number): Promise<{ rows: unknown[][]; result: PgQueryResult }> {
  return new Promise((resolve, reject) => {
    cursor.read(count, (error, rows, result) => {
      if (error) reject(error);
      else resolve({ rows, result });
    });
  });
}

async function closeCursor(cursor: Cursor): Promise<void> {
  try {
    await cursor.close();
  } catch {
    // The portal may already be closed after an error.
  }
}

/** Column rows grouped by qualified table name, keeping the first `limit` columns. */
function groupByTable(
  rows: Array<{ schema: string; table: string; column: string }>,
  limit = Infinity,
): Map<string, string[]> {
  const grouped = new Map<string, string[]>();
  for (const row of rows) {
    const key = `${row.schema}.${row.table}`;
    const columns = grouped.get(key) ?? [];
    if (columns.length < limit) columns.push(row.column);
    grouped.set(key, columns);
  }
  return grouped;
}

function parseRowId(rowId: string | undefined, pkColumns: string[]): (string | null)[] {
  if (!rowId) throw new Error('The row identity is missing. Reload the table and try again.');
  let parsed: unknown;
  try {
    parsed = JSON.parse(rowId);
  } catch {
    throw new Error('The row identity could not be parsed.');
  }
  if (!Array.isArray(parsed) || parsed.length !== pkColumns.length) {
    throw new Error('The row identity does not match the primary key.');
  }
  return parsed.map((value) => (value === null ? null : String(value)));
}

/**
 * Matches one row by its serialized primary key. `firstParam` continues the
 * numbering after the parameters an `update` already bound.
 */
function keyPredicate(
  rowId: string | undefined,
  pkColumns: string[],
  firstParam = 1,
): { where: string; params: (string | null)[] } {
  const key = parseRowId(rowId, pkColumns);
  return {
    where: pkColumns.map((column, index) => `${quoteIdent(column)} = $${firstParam + index}`).join(' and '),
    params: key,
  };
}
