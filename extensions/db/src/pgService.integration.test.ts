import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ConnectionProfile } from '@lattice/protocol';
import { PgService } from './pgService';

const enabled = process.env.LATTICE_INTEGRATION === '1' && dockerAvailable();
const container = `lattice-pg-${Date.now()}`;
let service: PgService | undefined;
let profile: ConnectionProfile | undefined;

function dockerAvailable(): boolean {
  try {
    execFileSync('docker', ['info'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function startPostgres(): Promise<number> {
  execFileSync(
    'docker',
    [
      'run',
      '-d',
      '--rm',
      '--name',
      container,
      '-p',
      '127.0.0.1::5432',
      '-e',
      'POSTGRES_PASSWORD=test',
      '-e',
      'POSTGRES_DB=lattice_test',
      'postgres:17-alpine',
    ],
    { stdio: 'pipe' },
  );
  const output = execFileSync('docker', ['port', container, '5432/tcp'], { encoding: 'utf8' }).trim();
  const port = Number(output.split(':').pop());
  if (!Number.isInteger(port) || port <= 0) throw new Error(`Could not read the Postgres port: ${output}`);
  return port;
}

async function waitForConnect(current: PgService): Promise<void> {
  const deadline = Date.now() + 45_000;
  let lastError: unknown;
  while (Date.now() < deadline) {
    try {
      await current.connect();
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

describe.skipIf(!enabled)('PgService against a real PostgreSQL container', () => {
  beforeAll(async () => {
    const port = await startPostgres();
    profile = {
      id: 'pg-integration',
      kind: 'postgres',
      name: 'integration',
      host: '127.0.0.1',
      port,
      database: 'lattice_test',
      user: 'postgres',
      ssl: 'disable',
      createdAt: 1,
      updatedAt: 1,
    };
    service = new PgService(profile, 'test');
    await waitForConnect(service);
    await service.pool.query(`
      create table public.customers (
        id bigint primary key,
        email text not null,
        plan text not null default 'free',
        created_at timestamptz not null default now()
      );
      create table public.orders (
        id bigint primary key,
        customer_id bigint not null references public.customers(id),
        total numeric(10,2) not null
      );
      create view public.customer_plans as select plan, count(*) as customers from customers group by plan;
      alter table public.customers add column nickname varchar(40);
      alter table public.customers add column profile jsonb;
      insert into public.customers (id, email, plan) values
        (1, 'ada@example.com', 'pro'),
        (2, 'grace@example.com', 'pro'),
        (3, 'linus@example.com', 'free');
      insert into public.orders (id, customer_id, total) values
        (1, 1, 120.50),
        (2, 1, 80.00),
        (3, 2, 40.25);
      update public.customers set nickname = 'ada-l', profile = '{"city":"London"}' where id = 1;
    `);
  }, 90_000);

  afterAll(async () => {
    await service?.dispose();
    try {
      execFileSync('docker', ['rm', '-f', container], { stdio: 'ignore' });
    } catch {
      // Container may already be gone.
    }
  });

  it('introspects schemas, tables, columns, keys and functions', async () => {
    const catalog = await service!.catalog();
    expect(catalog.database).toBe('lattice_test');
    const publicSchema = catalog.schemas.find((schema) => schema.name === 'public');
    expect(publicSchema).toBeDefined();
    const customers = publicSchema!.tables.find((table) => table.name === 'customers');
    expect(customers).toBeDefined();
    expect(customers!.columns.find((column) => column.name === 'id')).toMatchObject({
      dataType: 'bigint',
      isPrimaryKey: true,
      nullable: false,
    });
    expect(
      publicSchema!.tables.some((table) => table.name === 'customer_plans' && table.kind === 'view'),
    ).toBe(true);
    expect(publicSchema!.tables.some((table) => table.name === 'orders')).toBe(true);
  });

  it('searches every text column and returns the matching row with its key', async () => {
    const found = await service!.search({ query: 'grace' });
    expect(found.tablesTotal).toBeGreaterThan(0);
    const hit = found.hits.find((item) => item.table === 'customers' && item.column === 'email');
    expect(hit).toBeDefined();
    expect(hit!.key).toEqual({ id: '2' });
    expect(hit!.preview.find((entry) => entry.column === 'email')?.value).toBe('grace@example.com');

    const varchar = await service!.search({ query: 'ada-l' });
    expect(varchar.hits.find((item) => item.column === 'nickname')?.key).toEqual({ id: '1' });

    const json = await service!.search({ query: 'London' });
    expect(json.hits.find((item) => item.column === 'profile')?.key).toEqual({ id: '1' });

    // Numeric-only columns are not cast, so an order total is never scanned.
    const numeric = await service!.search({ query: '120.50' });
    expect(numeric.hits.some((item) => item.table === 'orders')).toBe(false);

    const short = await service!.search({ query: 'g' });
    expect(short.hits).toEqual([]);
  });

  it('lists backends, marks its own application and refuses to cancel them', async () => {
    const activity = await service!.activity({ connectionId: profile!.id, includeIdle: true });
    expect(activity.ownApplication).toBe('Lattice');
    const own = activity.sessions.find((session) => session.application === 'Lattice');
    expect(own).toBeDefined();
    const refusal = await service!.cancelSession(own!.pid, false);
    expect(refusal.ok).toBe(false);
  });

  it('executes SELECT and multi-statement scripts with string cells', async () => {
    const response = await service!.execute({
      connectionId: profile!.id,
      sessionId: 's1',
      sql: 'select id, email, plan from public.customers order by id',
      mode: 'auto',
      maxRows: 100,
    });
    expect(response.results).toHaveLength(1);
    expect(response.results[0]!.columns.map((column) => column.name)).toEqual(['id', 'email', 'plan']);
    expect(response.results[0]!.rows).toEqual([
      ['1', 'ada@example.com', 'pro'],
      ['2', 'grace@example.com', 'pro'],
      ['3', 'linus@example.com', 'free'],
    ]);

    const multi = await service!.execute({
      connectionId: profile!.id,
      sessionId: 's1',
      sql: 'insert into public.orders (id, customer_id, total) values (4, 3, 10.00); select count(*)::text as count from public.orders',
      mode: 'auto',
    });
    expect(multi.results).toHaveLength(2);
    expect(multi.results[0]!.command).toBe('INSERT');
    expect(multi.results[1]!.rows[0]?.[0]).toBe('4');
  });

  it('keeps a manual transaction open until commit or rollback', async () => {
    await service!.execute({
      connectionId: profile!.id,
      sessionId: 'tx',
      sql: 'insert into public.orders (id, customer_id, total) values (5, 3, 5.00)',
      mode: 'manual',
    });
    const inside = await service!.execute({
      connectionId: profile!.id,
      sessionId: 'tx',
      sql: 'select count(*)::text as count from public.orders',
      mode: 'manual',
    });
    expect(inside.results[0]!.rows[0]?.[0]).toBe('5');
    await service!.rollback('tx');

    const after = await service!.execute({
      connectionId: profile!.id,
      sessionId: 'tx',
      sql: 'select count(*)::text as count from public.orders',
      mode: 'auto',
    });
    expect(after.results[0]!.rows[0]?.[0]).toBe('4');
  });

  it('pages a result set with a server-side cursor', async () => {
    const first = await service!.execute({
      connectionId: profile!.id,
      sessionId: 'cursor',
      sql: 'select generate_series(1, 420) as n',
      mode: 'auto',
      maxRows: 100,
    });
    const result = first.results[0]!;
    expect(result.rows).toHaveLength(100);
    expect(result.truncated).toBe(true);
    expect(result.resultId).toBeDefined();

    const second = await service!.fetchMore({
      connectionId: profile!.id,
      resultId: result.resultId!,
      rows: 100,
    });
    expect(second.rows).toHaveLength(100);
    expect(second.rows[0]?.[0]).toBe('101');
    expect(second.truncated).toBe(true);
    service!.closeResult(result.resultId!);
  });

  it('loads a table page and edits rows through primary keys', async () => {
    const page = await service!.tableData({
      connectionId: profile!.id,
      schema: 'public',
      table: 'customers',
      limit: 2,
      offset: 0,
      orderBy: [{ column: 'id', direction: 'asc' }],
    });
    expect(page.rows).toHaveLength(2);
    expect(page.pkColumns).toEqual(['id']);
    expect(page.editable).toBe(true);
    expect(page.rowIds[0]).toBe(JSON.stringify(['1']));

    const preview = await service!.previewEdits({
      connectionId: profile!.id,
      schema: 'public',
      table: 'customers',
      pkColumns: ['id'],
      edits: [{ kind: 'update', rowId: page.rowIds[0]!, changes: { plan: 'team' } }],
    });
    expect(preview.statements[0]!.sql).toContain('update "public"."customers" set "plan" = $1');

    const result = await service!.submitEdits({
      connectionId: profile!.id,
      schema: 'public',
      table: 'customers',
      pkColumns: ['id'],
      edits: [
        { kind: 'update', rowId: page.rowIds[0]!, changes: { plan: 'team' } },
        {
          kind: 'insert',
          values: { id: '9', email: 'new@example.com', plan: 'free' },
        },
        { kind: 'delete', rowId: JSON.stringify(['9']) },
      ],
    });
    expect(result).toMatchObject({ updated: 1, inserted: 1, deleted: 1 });

    const verify = await service!.pool.query('select id, plan from public.customers order by id');
    expect(verify.rows).toContainEqual({ id: '1', plan: 'team' });
    expect(verify.rows.some((row) => row.id === '2')).toBe(true);
    expect(verify.rows.some((row) => row.id === '9')).toBe(false);
  });

  it('generates DDL and a view definition', async () => {
    const table = await service!.ddl('public', 'customers');
    expect(table.sql).toContain('create table "public"."customers"');
    expect(table.sql.toLowerCase()).toContain('primary key');
    const view = await service!.ddl('public', 'customer_plans');
    expect(view.sql.toLowerCase()).toContain('select');
  });
});
