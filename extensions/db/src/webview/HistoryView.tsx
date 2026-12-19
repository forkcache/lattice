import { DB_METHODS } from '@lattice/protocol';
import { EmptyState, Icon, IconButton, Loading, bridge } from '@lattice/ui/core';
import type { HistoryTab } from './store';
import { useDb } from './store';

export function HistoryView({ tab }: { tab: HistoryTab }) {
  const reload = () => void useDb.getState().openHistoryEntries(tab.id);

  const clear = async () => {
    const ok = await useDb
      .getState()
      .confirm('Clear query history?', 'All stored queries for Lattice will be removed.', 'Clear');
    if (!ok) return;
    await bridge.request(DB_METHODS.clearHistory);
    reload();
  };

  return (
    <div className="db-history">
      <div className="db-table-toolbar">
        <Icon name="history" size={13} />
        <span className="db-console-title">Query history</span>
        <span className="db-key-count">{tab.entries.length} entries</span>
        <span className="grow" />
        <IconButton icon="refresh" label="Reload history" onClick={reload} />
        <IconButton icon="trash" label="Clear history" onClick={() => void clear()} />
      </div>
      {tab.entries.length === 0 ? (
        tab.loading ? (
          <Loading label="Loading history…" />
        ) : (
          <EmptyState
            icon="history"
            title="No queries yet"
            hint="Queries you run in a console are stored locally."
          />
        )
      ) : (
        <div className="db-history-list">
          {tab.entries.map((entry) => (
            <div
              key={entry.id}
              className={`db-history-row ${entry.error ? 'error' : ''}`}
              onDoubleClick={() => useDb.getState().openConsole(entry.sql)}
              title="Double-click to open in a new console"
            >
              <span className="time">{formatTime(entry.startedAt)}</span>
              <span className="sql" title={entry.sql}>
                {entry.sql.replace(/\s+/g, ' ').trim()}
              </span>
              <span className="meta">
                {entry.rowCount} rows · {entry.durationMs} ms
              </span>
              {entry.error ? (
                <StatusBadge kind="error" text={entry.error} />
              ) : (
                <StatusBadge kind="ok" text="ok" />
              )}
              <span className="db-history-actions">
                <button
                  type="button"
                  className="lat-iconbtn"
                  title="Open in console"
                  onClick={() => useDb.getState().openConsole(entry.sql)}
                >
                  <Icon name="terminal" size={12} />
                </button>
                <button
                  type="button"
                  className="lat-iconbtn"
                  title="Copy SQL"
                  onClick={() => void useDb.getState().copy(entry.sql)}
                >
                  <Icon name="copy" size={12} />
                </button>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function StatusBadge({ kind, text }: { kind: 'ok' | 'error'; text: string }) {
  return (
    <span className={`db-history-status ${kind}`} title={text}>
      {kind === 'ok' ? 'ok' : 'error'}
    </span>
  );
}

/** Fixed 24-hour clock: a fixed-width stamp never clips in its column. */
function formatTime(value: number): string {
  return new Date(value).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}
