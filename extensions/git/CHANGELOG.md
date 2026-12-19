# Changelog

## 0.20.0

- Added automatic background fetch while the window is focused and idle. The Fetch button menu
  and settings control mode (`lattice.git.autoFetch`: `off`, `default` or `all`), interval
  (`autoFetchInterval`), tag handling (`autoFetchTags`) and pruning (`autoFetchPrune`); manual
  fetch or pull resets the interval, and failures back off without error notifications.
- Fixed the commit log failing with `fatal: ambiguous argument` when its branch filter referenced
  a deleted, renamed or pruned branch; it now falls back to the current branch (or `HEAD`).
- Cmd/Ctrl+C copies selected text instead of a commit hash while text is selected; the copy, cut
  and select-all shortcuts stand aside.
