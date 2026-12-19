import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const resolve = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: resolve('./src/webview'),
  base: './',
  build: {
    outDir: resolve('./dist/webview'),
    emptyOutDir: true,
    manifest: true,
    target: 'es2022',
    assetsDir: 'assets',
    sourcemap: false,
    rollupOptions: {
      input: resolve('./src/webview/index.html'),
      output: {
        // The SQL editor is the largest dependency; keep it in its own chunk so
        // the shell paints before CodeMirror is parsed.
        manualChunks(id) {
          if (
            id.includes('node_modules/@codemirror') ||
            id.includes('node_modules/@lezer') ||
            id.includes('node_modules/codemirror')
          ) {
            return 'codemirror';
          }
          if (id.includes('node_modules/@tanstack')) return 'vendor';
        },
      },
    },
  },
  resolve: {
    alias: {
      '@lattice/protocol': resolve('../../packages/protocol/src/index.ts'),
      '@lattice/ui/core': resolve('../../packages/ui/src/core.ts'),
      '@lattice/ui': resolve('../../packages/ui/src/index.ts'),
    },
  },
});
