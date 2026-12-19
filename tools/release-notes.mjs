// Renders GitHub release notes from the extension changelogs for one version.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const version = process.argv[2] ?? manifest.version;
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error('usage: node tools/release-notes.mjs <major.minor.patch>');
  process.exit(1);
}

function changelogSection(path) {
  const text = readFileSync(join(root, path), 'utf8');
  const escaped = version.replaceAll('.', '\\.');
  const heading = new RegExp(`^## \\[?${escaped}\\]?(?:\\s+-\\s+.*)?$`, 'm');
  const match = heading.exec(text);
  if (!match) {
    console.error(`${path} has no entry for ${version}`);
    process.exit(1);
  }
  const rest = text.slice(match.index + match[0].length);
  const next = rest.search(/^## /m);
  const body = (next === -1 ? rest : rest.slice(0, next)).trim();
  if (!body) {
    console.error(`${path} has an empty entry for ${version}`);
    process.exit(1);
  }
  return body;
}

const gitNotes = changelogSection('extensions/git/CHANGELOG.md');
const dbNotes = changelogSection('extensions/db/CHANGELOG.md');

process.stdout.write(`Lattice ${version} — Git and database tool windows for VS Code and Cursor.

## Lattice Git

${gitNotes}

## Lattice Database

${dbNotes}

## Downloads

| Asset | Contents |
| --- | --- |
| \`lattice-${version}.zip\` | Both VSIX packages, \`INSTALL.md\` and \`AGENT-INSTALL.md\` |
| \`lattice-git-${version}.vsix\` | Lattice Git extension |
| \`lattice-db-${version}.vsix\` | Lattice Database extension |
| \`SHA256SUMS\` | SHA-256 checksums for the assets above |

## Install

Requires VS Code or Cursor 1.96 or newer.

\`\`\`bash
cursor --install-extension lattice-git-${version}.vsix
cursor --install-extension lattice-db-${version}.vsix
\`\`\`

Use \`code --install-extension\` for VS Code, then reload the window. Verify downloads with \`sha256sum -c SHA256SUMS\` (\`shasum -a 256 -c SHA256SUMS\` on macOS). Full instructions are in \`INSTALL.md\`; \`AGENT-INSTALL.md\` is a runbook for coding agents.

Both extensions are self-contained bundles: no runtime Node.js or \`node_modules\` is required. MIT licensed.
`);
