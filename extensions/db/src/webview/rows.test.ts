import { describe, expect, it } from 'vitest';
import { dataIndex } from './rows';

describe('dataIndex', () => {
  it('keeps the data index of an existing row after earlier rows were removed', () => {
    // 10 fetched rows, row 2 is marked for deletion; the row that follows keeps index 3.
    const stillVisible = [0, 1, 3, 4].map((index) => dataIndex({ kind: 'existing', index }, 10));
    expect(stillVisible).toEqual([0, 1, 3, 4]);
    expect(stillVisible[2]).toBe(3);
  });

  it('places pending inserts after the fetched rows', () => {
    expect(dataIndex({ kind: 'insert', index: 0 }, 10)).toBe(10);
    expect(dataIndex({ kind: 'insert', index: 2 }, 10)).toBe(12);
  });
});
