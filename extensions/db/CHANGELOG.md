# Changelog

## 0.20.0

- Added connection import from pgAdmin 4, JetBrains IDEs, Another Redis Desktop Manager,
  RESP.app / Redis Desktop Manager, RedisInsight, `redis://` strings and JSON profiles. The
  pick list groups profiles by source, shows target and password state, supports bulk
  selection, and JetBrains profiles include their login name and `~/.pgpass` password.
- Added nested connection groups with icons and colours, ordering preserved across edits, and
  sidebar grouping shared by PostgreSQL and Redis connections.
- Added per-project and global connection scopes, a kind filter, a collapsible sidebar and a
  themed connection dialog.
- Fixed Run at cursor leaving its statement selected, live pools remaining open when removing
  all saved connections, and failed table reads being cached.
