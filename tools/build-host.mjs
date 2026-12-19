import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const [entry, outfile] = process.argv.slice(2);
if (!entry || !outfile) {
  console.error('usage: node tools/build-host.mjs <entry.ts> <outfile.js>');
  process.exit(1);
}

const absoluteOut = resolve(process.cwd(), outfile);
mkdirSync(dirname(absoluteOut), { recursive: true });

await build({
  entryPoints: [resolve(process.cwd(), entry)],
  outfile: absoluteOut,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: ['node20'],
  external: ['vscode', 'pg-native', '@node-rs/xxhash'],
  sourcemap: false,
  minify: process.env.LATTICE_MINIFY === '1',
  logLevel: 'info',
  banner: {
    js: '/* Lattice extension — bundled with esbuild. */',
  },
});
