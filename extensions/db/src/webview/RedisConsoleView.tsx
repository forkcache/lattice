import { useEffect, useRef } from 'react';
import { Icon } from '@lattice/ui/core';
import type { RedisConsoleTab } from './store';
import { useDb } from './store';

export function RedisConsoleView({ tab }: { tab: RedisConsoleTab }) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [tab.entries.length, tab.running]);

  return (
    <div className="db-redis-console">
      <div className="db-console-toolbar">
        <Icon name="terminal" size={13} />
        <span className="db-console-title">Redis command console</span>
        <span className="grow" />
        <button
          type="button"
          className="lat-btn"
          title="Clear the console history"
          onClick={() => useDb.getState().updateTab(tab.id, { entries: [] } as never)}
        >
          Clear
        </button>
      </div>
      <div className="db-redis-log">
        {tab.entries.length === 0 && (
          <div className="db-redis-hint">
            Type a command, for example <code>SCAN 0 MATCH user:* COUNT 10</code> or{' '}
            <code>HGETALL session:42</code>. Arguments are split like a shell; quote values with spaces.
          </div>
        )}
        {tab.entries.map((entry) => (
          <div className="db-redis-entry" key={entry.id}>
            <div className="db-redis-command">
              <span className="prompt">redis&gt;</span> {entry.command}
            </div>
            {entry.error ? (
              <pre className="db-redis-error">{entry.error}</pre>
            ) : entry.result !== undefined ? (
              <pre className="db-redis-result">
                {JSON.stringify(entry.result, null, 2)}
                {entry.type && <span className="db-redis-result-type">{entry.type}</span>}
              </pre>
            ) : null}
            {entry.durationMs !== undefined && (
              <span className="db-redis-duration">{entry.durationMs} ms</span>
            )}
          </div>
        ))}
        {tab.running && (
          <div className="db-redis-command">
            <span className="prompt">redis&gt;</span> <span className="lat-spinner small" />
          </div>
        )}
        <div ref={endRef} />
      </div>
      <div className="db-redis-input">
        <span className="prompt">redis&gt;</span>
        <input
          value={tab.command}
          onChange={(event) => useDb.getState().setRedisCommand(tab.id, event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              void useDb.getState().redisCommand(tab.id);
            }
          }}
          placeholder="SET key value EX 60"
          spellCheck={false}
          autoFocus
        />
        <button
          type="button"
          className="lat-btn primary"
          title="Run the command against this Redis database"
          disabled={tab.running || !tab.command.trim()}
          onClick={() => void useDb.getState().redisCommand(tab.id)}
        >
          Send
        </button>
      </div>
    </div>
  );
}
