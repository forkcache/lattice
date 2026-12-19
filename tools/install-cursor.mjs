// Builds, packages and installs both Lattice extensions into Cursor so every
// local update lands in the editor with one command.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

// npm and cursor are .cmd shims on Windows, which execFile can only start through cmd.exe.
function run(command, args) {
  if (process.platform === 'win32') {
    execFileSync('cmd.exe', ['/c', command, ...args], { cwd: root, stdio: 'inherit' });
    return;
  }
  execFileSync(command, args, { cwd: root, stdio: 'inherit' });
}

run('npm', ['run', 'package']);

for (const name of ['git', 'db']) {
  const manifest = JSON.parse(readFileSync(join(root, 'extensions', name, 'package.json'), 'utf8'));
  const vsix = join(root, 'dist', `${manifest.name}-${manifest.version}.vsix`);
  if (!existsSync(vsix)) throw new Error(`Missing ${vsix}`);
  run('cursor', ['--install-extension', vsix, '--force']);
  console.log(`Installed ${manifest.name} ${manifest.version}`);
}

console.log(`Lattice ${version} installed into Cursor. Reload Cursor windows to pick up the update.`);
