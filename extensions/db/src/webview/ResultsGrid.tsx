import { useMemo, useState } from 'react';
import type { QueryResult } from '@lattice/protocol';
import { isNumericType } from '@lattice/protocol';
import {
  Grid,
  Icon,
  SearchInput,
  uiMetrics,
  useDelayedState,
  useEscapeKey,
  useNarrowPanel,
  type GridColumn,
} from '@lattice/ui/core';
import { useDb } from './store';
import { INSPECT_DELAY, ValueInspector, type InspectedValue } from './ValueInspector';

export function ResultsGrid({
  result,
  onFetchMore,
  onExport,
  onCopy,
}: {
  result: QueryResult;
  onFetchMore?: () => void;
  onExport?: (format: 'csv' | 'json' | 'sql') => void;
  onCopy?: (text: string) => void;
}) {
  const [selected, setSelected] = useState(-1);
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);
  // The panel opens a beat after the click, so the first half of a double click
  // cannot put the panel under the pointer and swallow the copy.
  const {
    value: inspected,
    schedule: scheduleInspect,
    cancel: cancelInspect,
    clear: closeInspect,
  } = useDelayedState<InspectedValue>(INSPECT_DELAY);
  const { ref: bodyRef, narrow } = useNarrowPanel();

  // Escape dismisses the value panel, as it would a tooltip or a dialog, and
  // cancels a click that is still waiting to open it.
  useEscapeKey(true, closeInspect);
  // Subscribed so a density change repaints the grid at the new row height.
  useDb((state) => state.config.ui.density);
  const rows = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    const visible = needle
      ? result.rows.filter((row) => row.some((cell) => cell !== null && cell.toLowerCase().includes(needle)))
      : result.rows;
    if (!sort) return visible;
    const index = Number(sort.key.split(':')[0]);
    const factor = sort.direction === 'asc' ? 1 : -1;
    return [...visible].sort((a, b) => {
      const left = a[index] ?? '';
      const right = b[index] ?? '';
      const asNumber = Number(left) - Number(right);
      const comparison =
        Number.isFinite(asNumber) && left !== '' && right !== '' ? asNumber : left.localeCompare(right);
      return comparison * factor;
    });
  }, [result.rows, filter, sort]);
  const columns = useMemo<GridColumn[]>(() => {
    return result.columns.map((column, index) => ({
      key: `${index}:${column.name}`,
      label: column.name,
      subLabel: column.dataType,
      icon: column.primaryKey ? 'key' : undefined,
      width: columnWidth(column.name, result.rows, index),
      fitWidth: columnWidth(column.name, result.rows, index),
      align: isNumericType(column.dataType) ? 'right' : 'left',
      sorted: sort?.key === `${index}:${column.name}` ? sort.direction : undefined,
    }));
  }, [result, sort]);

  return (
    <div className="db-result">
      <div className="db-result-toolbar">
        <SearchInput
          className="db-result-filter"
          value={filter}
          onChange={setFilter}
          placeholder="Filter rows"
        />
        <span className="db-rowcount">
          {filter.trim() ? `${rows.length} of ${result.rowCount}` : result.rowCount}{' '}
          {result.rowCount === 1 ? 'row' : 'rows'}
        </span>
        <span className="db-duration">{result.durationMs} ms</span>
        {result.command && <span className="db-command">{result.command}</span>}
        <span className="grow" />
        {result.truncated && onFetchMore && (
          <button type="button" className="lat-btn" title="Fetch the next page of rows" onClick={onFetchMore}>
            <Icon name="arrow-down" size={12} /> Fetch next
          </button>
        )}
        {onExport && (
          <span className="db-export">
            <button type="button" className="lat-btn" onClick={() => onExport('csv')} title="Export CSV">
              <Icon name="cloud-download" size={12} /> CSV
            </button>
            <button type="button" className="lat-btn" onClick={() => onExport('json')} title="Export JSON">
              <Icon name="copy" size={12} /> JSON
            </button>
            <button
              type="button"
              className="lat-btn"
              onClick={() => onExport('sql')}
              title="Export SQL inserts"
            >
              <Icon name="code" size={12} /> SQL
            </button>
          </span>
        )}
      </div>
      <div className={`db-result-body ${narrow ? 'narrow' : ''}`} ref={bodyRef}>
        <Grid
          rows={rows}
          rowHeight={uiMetrics().row}
          columns={columns}
          rowKey={(_, index) => String(index)}
          selectedIndex={selected}
          onSelect={setSelected}
          onSort={(column) =>
            setSort((current) =>
              current?.key === column.key
                ? { key: column.key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
                : { key: column.key, direction: 'asc' },
            )
          }
          onCellClick={(row, _index, column) => {
            const index = Number(column.key.split(':')[0]);
            scheduleInspect({
              field: column.key.split(':').slice(1).join(':'),
              type: result.columns[index]?.dataType,
              value: row[index] ?? null,
            });
          }}
          onCellDoubleClick={
            onCopy
              ? (row, _index, column) => {
                  cancelInspect();
                  const index = Number(column.key.split(':')[0]);
                  if (Number.isInteger(index)) onCopy(row[index] ?? 'NULL');
                }
              : undefined
          }
          renderCell={(row, column) => {
            const index = Number(column.key.split(':')[0]);
            const value = row[index] ?? null;
            if (value === null) return <span className="db-null">NULL</span>;
            return <span title={value}>{value}</span>;
          }}
          empty={<div className="lat-empty">Query returned no rows.</div>}
        />
        {inspected && (
          <ValueInspector
            field={inspected.field}
            type={inspected.type}
            value={inspected.value}
            onClose={closeInspect}
            onCopy={(text) => void useDb.getState().copy(text)}
            placement={narrow ? 'bottom' : 'side'}
          />
        )}
      </div>
    </div>
  );
}

export function columnWidth(name: string, rows: (string | null)[][], index: number): number {
  let longest = name.length;
  const limit = Math.min(rows.length, 40);
  for (let row = 0; row < limit; row++) {
    const value = rows[row]?.[index];
    if (value && value.length > longest) longest = value.length;
  }
  return Math.max(90, Math.min(320, longest * 7 + 28));
}
