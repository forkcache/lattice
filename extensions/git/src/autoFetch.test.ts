import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GitService } from './gitService';
import type { AutoFetcherDeps } from './autoFetch';

const harness = vi.hoisted(() => ({
  focused: true,
  listener: undefined as ((state: { focused: boolean }) => void) | undefined,
}));

vi.mock('vscode', () => ({
  window: {
    get state() {
      return { focused: harness.focused };
    },
    onDidChangeWindowState(listener: (state: { focused: boolean }) => void) {
      harness.listener = listener;
      return {
        dispose: () => {
          harness.listener = undefined;
        },
      };
    },
  },
}));

const { AutoFetcher } = await import('./autoFetch');

function makeDeps() {
  const fetch = vi.fn(async (_options: unknown) => ({ ok: true, message: '', stderr: '', code: 0 }));
  const service = {
    defaultRemote: vi.fn(async () => 'origin'),
    remoteNames: vi.fn(async () => ['origin']),
    fetch,
  } as unknown as GitService;
  const onFinished = vi.fn();
  const onStatus = vi.fn();
  const deps: AutoFetcherDeps = {
    service: () => service,
    config: () => ({ mode: 'default', interval: 60, prune: true, tags: 'auto' }),
    isIdle: () => true,
    onFinished,
    onStatus,
  };
  return { deps, fetch, onFinished, onStatus };
}

beforeEach(() => {
  vi.useFakeTimers();
  harness.focused = true;
});

afterEach(() => {
  vi.useRealTimers();
});

describe('AutoFetcher', () => {
  it('waits the initial delay, fetches the default remote and records the success', async () => {
    const { deps, fetch, onFinished } = makeDeps();
    const fetcher = new AutoFetcher(deps);
    fetcher.start();
    fetcher.repositoryChanged();

    await vi.advanceTimersByTimeAsync(2_999);
    expect(fetch).not.toHaveBeenCalled();
    expect(fetcher.status().nextRunAt).not.toBeNull();

    await vi.advanceTimersByTimeAsync(1);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[0]).toMatchObject({
      remote: 'origin',
      all: false,
      prune: true,
      tags: 'auto',
    });
    expect(fetcher.status()).toMatchObject({ running: false, lastError: null });
    expect(fetcher.status().lastSuccessAt).not.toBeNull();
    expect(onFinished).toHaveBeenCalledWith({ ok: true, error: null });
    fetcher.dispose();
  });

  it('backs off exponentially on failures and clears the error after a success', async () => {
    const { deps, fetch, onFinished } = makeDeps();
    fetch.mockResolvedValue({
      ok: false,
      message: 'fatal: unable to access remote\nmore',
      stderr: '',
      code: 128,
    });
    const fetcher = new AutoFetcher(deps);
    fetcher.start();
    fetcher.repositoryChanged();

    await vi.advanceTimersByTimeAsync(3_000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetcher.status().lastError).toBe('fatal: unable to access remote');
    expect(onFinished).toHaveBeenCalledWith({ ok: false, error: 'fatal: unable to access remote' });

    // Failure #1 doubles the 60 s interval to 120 s.
    await vi.advanceTimersByTimeAsync(119_999);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetch).toHaveBeenCalledTimes(2);

    // Failure #2 doubles it again to 240 s.
    await vi.advanceTimersByTimeAsync(239_999);
    expect(fetch).toHaveBeenCalledTimes(2);
    fetch.mockResolvedValue({ ok: true, message: '', stderr: '', code: 0 });
    await vi.advanceTimersByTimeAsync(1);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetcher.status().lastError).toBeNull();
    expect(fetcher.status().lastSuccessAt).not.toBeNull();
    fetcher.dispose();
  });

  it('ignores an in-flight fetch after the repository changed', async () => {
    const { deps, fetch, onFinished } = makeDeps();
    let resolveFetch!: (value: { ok: boolean; message: string; stderr: string; code: number }) => void;
    fetch.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );
    const fetcher = new AutoFetcher(deps);
    fetcher.start();
    fetcher.repositoryChanged();

    await vi.advanceTimersByTimeAsync(3_000);
    expect(fetch).toHaveBeenCalledTimes(1);
    fetcher.repositoryChanged();
    resolveFetch({ ok: true, message: '', stderr: '', code: 0 });
    await vi.advanceTimersByTimeAsync(0);

    expect(onFinished).not.toHaveBeenCalled();
    expect(fetcher.status().lastSuccessAt).toBeNull();
    expect(fetcher.status().running).toBe(false);
    // The new repository gets a fresh initial delay instead of the old interval.
    expect(fetcher.status().nextRunAt).toBe(Date.now() + 3_000);
    fetcher.dispose();
  });

  it('pauses while the window is unfocused and resumes when focused', async () => {
    const { deps, fetch } = makeDeps();
    const fetcher = new AutoFetcher(deps);
    fetcher.start();
    fetcher.repositoryChanged();

    harness.focused = false;
    harness.listener?.({ focused: false });
    expect(fetcher.status().nextRunAt).toBeNull();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetch).not.toHaveBeenCalled();

    harness.focused = true;
    harness.listener?.({ focused: true });
    expect(fetcher.status().nextRunAt).not.toBeNull();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(fetch).toHaveBeenCalledTimes(1);
    fetcher.dispose();
  });
});
