# Changelog

All notable changes to Lattice Database are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.22.1] - 2026-12-19

### Changed

- Version aligned with Lattice Git 0.22.1; no Lattice Database changes.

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

- Added connection import from pgAdmin 4, JetBrains IDEs, Another Redis Desktop Manager,
  RESP.app / Redis Desktop Manager, RedisInsight, `redis://` strings and JSON profiles. The
  pick list groups profiles by source, shows target and password state, supports bulk
  selection, and JetBrains profiles include their login name and `~/.pgpass` password.
- Added nested connection groups with icons and colours, ordering preserved across edits, and
  sidebar grouping shared by PostgreSQL and Redis connections.
- Added per-project and global connection scopes, a kind filter, a collapsible sidebar and a
  themed connection dialog.

### Fixed

- Fixed Run at cursor leaving its statement selected, live pools remaining open when removing
  all saved connections, and failed table reads being cached.
