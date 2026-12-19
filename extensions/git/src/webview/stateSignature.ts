import type { GitRepoState } from '@lattice/protocol';

/** Everything the log and details views show; a repeat must not repaint. */
export function repoSignature(state: GitRepoState): string {
  return [
    state.head ?? '',
    state.branch ?? '',
    state.detached ? '1' : '0',
    state.ahead,
    state.behind,
    state.conflicted ? '1' : '0',
    state.operation ?? '',
    state.stashCount,
    state.upstream ?? '',
    state.name,
    state.root,
    ...state.entries.map(
      (entry) =>
        `${entry.path}|${entry.origPath ?? ''}|${entry.status}|${entry.index}|${entry.worktree}|${entry.conflicted ? '1' : '0'}`,
    ),
    ...state.refs.map(
      (ref) => `${ref.fullName}|${ref.sha}|${ref.isCurrent ? '1' : '0'}|${ref.ahead ?? 0}|${ref.behind ?? 0}`,
    ),
  ].join('\u0001');
}

/** History inputs only: a worktree edit must not reload the commit log. */
export function historySignature(state: GitRepoState): string {
  return [
    state.root,
    state.head ?? '',
    state.branch ?? '',
    state.detached ? '1' : '0',
    state.upstream ?? '',
    state.ahead,
    state.behind,
    ...state.refs.map((ref) => `${ref.fullName}:${ref.sha}:${ref.isCurrent ? '1' : '0'}`),
  ].join('\u0001');
}
