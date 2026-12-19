/** A grid row knows where it lives in the table's data space. */
export interface RowRef {
  kind: 'existing' | 'insert';
  /** Index within the fetched rows for existing rows, within pending inserts otherwise. */
  index: number;
}

/**
 * Grids hide rows marked for deletion, so a display index is not a data index.
 * Every write goes through this mapping.
 */
export function dataIndex(row: RowRef, existingRows: number): number {
  return row.kind === 'existing' ? row.index : existingRows + row.index;
}
