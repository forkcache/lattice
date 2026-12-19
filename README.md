# Lattice

[![CI](https://github.com/mustafaulker/lattice/actions/workflows/ci.yml/badge.svg)](https://github.com/mustafaulker/lattice/actions/workflows/ci.yml)

Two focused tool windows for VS Code and Cursor that follow the editor's theme, fonts and density:

- **Lattice Git** — commit graph, staging and line-level diffs, branches, history rewriting, blame, worktrees and background auto fetch.
- **Lattice Database** — PostgreSQL and Redis clients with connection import, SQL consoles, table editing, catalog and ER views, and key inspection.

Both extensions are self-contained bundles: no runtime Node.js or `node_modules` is required.

## Install

Download the latest release from [GitHub Releases](https://github.com/mustafaulker/lattice/releases/latest). Each release attaches the archive `lattice-<version>.zip` (both VSIX files, `INSTALL.md` and `AGENT-INSTALL.md`), the individual VSIX files and `SHA256SUMS`.

```bash
cursor --install-extension lattice-git-0.20.1.vsix
cursor --install-extension lattice-db-0.20.1.vsix
```

Verify downloads with `sha256sum -c SHA256SUMS` (`shasum -a 256 -c SHA256SUMS` on macOS). Use `code --install-extension` for VS Code, or open the Extensions view and choose **... → Install from VSIX...**. Reload the window after installing. Requirements, updates and troubleshooting are covered in [docs/INSTALL.md](docs/INSTALL.md).

For agent-assisted installation, point the agent at [docs/AGENT-INSTALL.md](docs/AGENT-INSTALL.md); the runbook is also included in the release archive.

## Repository layout

```text
extensions/git      Lattice Git extension (host service, panel, webview)
extensions/db       Lattice Database extension (PostgreSQL and Redis services, panels, webviews)
packages/protocol   Shared RPC protocol, diff parser and patch builders, SQL splitter, graph layout
packages/ui         Shared React components, CodeMirror editor, theme tokens and appearance config
tools               Build, packaging, smoke-test and release scripts
docs                Installation guide and agent install runbook
types               Ambient TypeScript declarations for stylesheet imports
```

## Development

```bash
npm install            # Node.js 22.12+ (see .nvmrc)
npm run verify         # typecheck and unit tests
npm run build          # host bundles and webview builds
npm run package        # build and package both VSIX files into dist/
npm run install:cursor # package and install both extensions into Cursor
npm run format         # format files with Prettier
npm run format:check   # verify formatting
npm run release:zip    # build, package and create dist/lattice-<version>.zip
```

Version bumps happen only when cutting a release: patch for fixes, minor for features. The root package, shared packages and both extensions share one version, so VSIX and archive names follow automatically. Use `npm run bump -- <version>` to update manifests and documentation.

## Releasing

Releases are built and published by [`.github/workflows/release.yml`](.github/workflows/release.yml) when a version tag is pushed. Update both extension changelogs, bump the version, commit and push the matching tag:

```bash
npm run bump -- 0.20.1
# add the 0.20.1 section to extensions/git/CHANGELOG.md and extensions/db/CHANGELOG.md
git commit -am "chore(release): 0.20.1"
git tag -a v0.20.1 -m "Lattice 0.20.1"
git push origin main v0.20.1
```

The workflow checks that the tag matches every manifest, runs unit and integration tests, builds the archive and VSIX files with `SHA256SUMS`, renders release notes from the extension changelogs, and publishes the GitHub release as immutable. Use `npm run release:notes -- <version>` locally to preview the generated notes.

## Testing

`npm run verify` runs typecheck and unit tests. Integration tests start ephemeral PostgreSQL and Redis containers and are skipped unless enabled:

```bash
npm run test:integration
```

`npm run smoke:host` loads the bundled extensions with a minimal `vscode` API.

## Settings

Both windows share appearance settings under `lattice.<extension>.ui.*`: `density`, `typeScale`, `radius`, `motion`, `fontFamily`, `accent`, `zebra` and `monoValues`; Git adds `ui.relativeDates`.

- **Git:** `lattice.git.statusBar`, `pullMode`, `runHooks`, `confirmDestructive`, `logLimit`, `autoRefresh`, and the background fetch settings `autoFetch`, `autoFetchInterval`, `autoFetchTags` and `autoFetchPrune` (also available from the Fetch menu).
- **Database:** `lattice.db.maxRows`, `confirmWrites`, `connectTimeoutMs` and `historyLimit`.

## License

MIT — see [LICENSE](LICENSE).
