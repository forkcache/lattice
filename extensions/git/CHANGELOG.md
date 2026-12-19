# Changelog

All notable changes to Lattice Git are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.22.1] - 2026-12-19

### Fixed

- Use a valid Marketplace category.

## [0.22.0] - 2026-12-19

### Added

- Publish to the VS Code Marketplace.

## [0.21.1] - 2026-12-19

### Fixed

- Add third-party notices and registry install steps.

## [0.21.0] - 2026-12-19

### Added

- Add project rules and automated releases.

## [0.20.1] - 2026-12-19

### Changed

- Repository maintenance release with commit-history and release-tooling updates; no user-facing extension changes.

## [0.20.0] - 2026-12-19

### Added

- Added automatic background fetch while the window is focused and idle. The Fetch button menu
  and settings control mode (`lattice.git.autoFetch`: `off`, `default` or `all`), interval
  (`autoFetchInterval`), tag handling (`autoFetchTags`) and pruning (`autoFetchPrune`); manual
  fetch or pull resets the interval, and failures back off without error notifications.

### Fixed

- Fixed the commit log failing with `fatal: ambiguous argument` when its branch filter referenced
  a deleted, renamed or pruned branch; it now falls back to the current branch (or `HEAD`).
- Cmd/Ctrl+C copies selected text instead of a commit hash while text is selected; the copy, cut
  and select-all shortcuts stand aside.
