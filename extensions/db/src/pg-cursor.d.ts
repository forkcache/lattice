declare module 'pg-cursor' {
  import type { QueryResult } from 'pg';

  interface CursorConfig {
    rowMode?: 'array' | 'object';
    types?: unknown;
  }

  class Cursor {
    constructor(text: string, values?: readonly unknown[] | null, config?: CursorConfig);
    read(rowCount: number): Promise<QueryResult>;
    read(
      rowCount: number,
      callback: (error: Error | null, rows: unknown[][], result: QueryResult) => void,
    ): void;
    close(): Promise<void>;
    close(callback: (error?: Error) => void): void;
  }

  export = Cursor;
}
