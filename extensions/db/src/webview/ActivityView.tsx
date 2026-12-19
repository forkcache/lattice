import { useEffect, useMemo, useState } from 'react';
import type { DbActivitySession } from '@lattice/protocol';
import { Checkbox, ContextMenu, EmptyState, Icon, SearchInput, type MenuEntry } from '@lattice/ui/core';
import { useDb, type ActivityTab } from './store';

const REFRESH_MS = 4000;

/**
 * Running backends, newest first: the admin view a database tool is expected to
 * have. Cancelling is a signal to the server; terminating is guarded by a
 * confirmation and refuses the tool window's own backend.
 */
export function ActivityView({ tab }: { tab: ActivityTab }) {
  const [filter, setFilter] = useState('');
  const [menu, setMenu] = useState<{ x: number; y: number; entries: MenuEntry[] } | null>(null);

  useEffect(() => {
    if (!tab.autoRefresh) return;
    const timer = setInterval(() => {
      if (!document.hidden) void useDb.getState().loadActivity(tab.id);
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [tab.autoRefresh, tab.id]);

  const sessions = useMemo(() => {
    const list = tab.result?.sessions ?? [];
    const text = filter.trim().toLowerCase();
    if (!text) return list;
    return list.filter((session) =>
      [session.user, session.database, session.application, session.state, session.query]
        .join(' ')
        .toLowerCase()
        .includes(text),
    );
  }, [tab.result, filter]);

  const entriesFor = (session: DbActivitySession): MenuEntry[] => [
    {
      label: 'Copy Query',
      icon: 'copy',
      onSelect: () => void useDb.getState().copy(session.query),
    },
    {
      label: 'Copy PID',
      icon: 'copy',
      onSelect: () => void useDb.getState().copy(String(session.pid)),
    },
    { separator: true },
    {
      label: 'Cancel Query',
      icon: 'stop',
      onSelect: () => void useDb.getState().cancelSession(tab.id, session.pid, false),
    },
    {
      label: 'Terminate Session',
      icon: 'trash',
      danger: true,
      onSelect: () => void useDb.getState().cancelSession(tab.id, session.pid, true),
    },
  ];

  return (
    <div className="db-activity">
      <div className="db-activity-bar">
        <SearchInput value={filter} onChange={setFilter} placeholder="Filter sessions" />
        <span className="db-activity-stats">
          {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'}
          {tab.result ? ` · ${tab.result.durationMs} ms` : ''}
        </span>
        <span className="grow" />
        <label className="db-activity-auto">
          <Checkbox
            checked={tab.autoRefresh}
            onChange={(value) => useDb.getState().setActivityAutoRefresh(tab.id, value)}
            label="Auto refresh"
          />
          <span>Auto refresh</span>
        </label>
        <button
          type="button"
          className="lat-btn"
          title="Reload the running sessions"
          onClick={() => void useDb.getState().loadActivity(tab.id)}
        >
          <Icon name="refresh" size={12} /> Refresh
        </button>
      </div>

      {tab.error && (
        <div className="db-search-error">
          <Icon name="error" size={13} /> {tab.error}
        </div>
      )}

      {sessions.length > 0 ? (
        <>
          <div className="db-activity-head">
            <span className="col-state">State</span>
            <span className="col-pid">PID</span>
            <span className="col-user">User</span>
            <span className="col-db">Database</span>
            <span className="col-time">Running</span>
            <span className="col-query">Query</span>
            <span className="col-actions" />
          </div>
          <div className="db-activity-scroll">
            {sessions.map((session) => {
              const own = session.application === tab.result?.ownApplication;
              return (
                <div
                  className={`db-activity-row ${own ? 'own' : ''}`}
                  key={session.pid}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    setMenu({ x: event.clientX, y: event.clientY, entries: entriesFor(session) });
                  }}
                  title={`${session.application || 'session'} · ${session.client}${own ? ' · this tool window' : ''}`}
                >
                  <span className={`db-state ${stateTone(session)}`}>
                    {session.state || 'unknown'}
                    {session.waitEvent ? <em>{session.waitEvent}</em> : null}
                  </span>
                  <span className="col-pid mono">{session.pid}</span>
                  <span className="col-user">{session.user}</span>
                  <span className="col-db">{session.database}</span>
                  <span className="col-time mono">{duration(session.durationMs)}</span>
                  <span className="col-query mono">
                    {session.query.replace(/\s+/g, ' ').slice(0, 400) || '—'}
                  </span>
                  <span className="col-actions">
                    {own ? (
                      <span className="db-own-tag" title="A connection of this tool window">
                        this app
                      </span>
                    ) : (
                      <>
                        {session.state !== 'idle' && (
                          <button
                            type="button"
                            className="lat-iconbtn"
                            title="Cancel query"
                            onClick={() => void useDb.getState().cancelSession(tab.id, session.pid, false)}
                          >
                            <Icon name="stop" size={11} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="lat-iconbtn"
                          title="Terminate session"
                          onClick={() => void useDb.getState().cancelSession(tab.id, session.pid, true)}
                        >
                          <Icon name="trash" size={12} />
                        </button>
                      </>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        !tab.loading && (
          <EmptyState
            icon="layers"
            title={filter ? 'No matching sessions' : 'No active sessions'}
            hint={
              filter
                ? 'Clear the filter to see every backend.'
                : 'Idle connections are hidden; a session appears as soon as it runs a query.'
            }
          />
        )
      )}

      {menu && <ContextMenu x={menu.x} y={menu.y} entries={menu.entries} onClose={() => setMenu(null)} />}
    </div>
  );
}

function stateTone(session: DbActivitySession): string {
  if (session.waitEvent) return 'waiting';
  if (session.state === 'active') return 'active';
  if (session.state === 'idle in transaction' || session.state === 'idle in transaction (aborted)')
    return 'stuck';
  return 'idle';
}

function duration(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—';
  if (ms < 1000) return `${Math.max(0, Math.round(ms))} ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 1 : 0)} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${Math.round(seconds % 60)}s`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
