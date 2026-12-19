import { describe, expect, it } from 'vitest';
import type { GitRepoState } from '@lattice/protocol';
import { historySignature, repoSignature } from './stateSignature';

function state(patch: Partial<GitRepoState> = {}): GitRepoState {
  return {
    name: 'lattice',
    root: '/repo',
    head: 'abc',
    branch: 'main',
    detached: false,
    ahead: 1,
    behind: 0,
    upstream: 'origin/main',
    entries: [{ path: 'a.ts', status: 'modified', index: '.', worktree: 'M', conflicted: false }],
    refs: [
      {
        name: 'main',
        fullName: 'refs/heads/main',
        kind: 'local',
        sha: 'abc',
        isCurrent: true,
        ahead: 1,
        behind: 0,
      } as GitRepoState['refs'][number],
    ],
    stashCount: 0,
    operation: null,
    conflicted: false,
    remotes: [],
    user: null,
    hasCommits: true,
    ...patch,
  } as GitRepoState;
}

describe('repoSignature', () => {
  it('matches a repeated state even when the arrays are new instances', () => {
    const first = state();
    const second = state({ entries: first.entries.map((entry) => ({ ...entry })) });
    expect(repoSignature(first)).toBe(repoSignature(second));
  });

  it('changes when an entry status changes', () => {
    const first = state();
    const second = state({ entries: [{ ...first.entries[0]!, status: 'added' }] });
    expect(repoSignature(first)).not.toBe(repoSignature(second));
  });
});

describe('historySignature', () => {
  it('ignores worktree edits but follows ref moves', () => {
    const first = state();
    const edited = state({ entries: [{ ...first.entries[0]!, worktree: 'MM' }] });
    const moved = state({ head: 'def' });
    expect(historySignature(first)).toBe(historySignature(edited));
    expect(historySignature(first)).not.toBe(historySignature(moved));
  });

  it('follows upstream and ahead/behind counters', () => {
    const first = state();
    expect(historySignature(state({ ahead: 2 }))).not.toBe(historySignature(first));
    expect(historySignature(state({ behind: 1 }))).not.toBe(historySignature(first));
    expect(historySignature(state({ upstream: 'origin/dev' }))).not.toBe(historySignature(first));
  });
});
