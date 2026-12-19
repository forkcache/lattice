export interface ManifestChunk {
  file: string;
  css?: string[];
  imports?: string[];
  isEntry?: boolean;
}

export function findManifestEntry(manifest: Record<string, ManifestChunk>): {
  entryKey: string;
  entry: ManifestChunk;
} {
  const entryKey = manifest['index.html']
    ? 'index.html'
    : Object.keys(manifest).find((key) => manifest[key]?.isEntry);
  const entry = entryKey ? manifest[entryKey] : undefined;
  if (!entryKey || !entry) throw new Error('No entry found in the webview manifest.');
  return { entryKey, entry };
}

/**
 * Every stylesheet the entry's chunk graph needs, in load order.
 *
 * A bundle can split its CSS per chunk: the base styles may end up on a shared
 * chunk while the view's own rules stay on the entry. Reading only the entry's
 * `css` list then drops the base rules and the webview renders unstyled.
 */
export function collectStyleFiles(manifest: Record<string, ManifestChunk>, entryKey: string): string[] {
  const visited = new Set<string>();
  const files: string[] = [];
  const visit = (key: string) => {
    if (visited.has(key)) return;
    visited.add(key);
    const chunk = manifest[key];
    if (!chunk) return;
    for (const imported of chunk.imports ?? []) visit(imported);
    for (const file of chunk.css ?? []) if (!files.includes(file)) files.push(file);
  };
  visit(entryKey);
  return files;
}

export interface WebviewAssets {
  cspSource: string;
  scriptUri: string;
  styleUris: string[];
  title?: string;
}

export function renderWebviewHtml(assets: WebviewAssets): string {
  const title = escapeHtml(assets.title ?? 'Lattice');
  const styles = assets.styleUris
    .map((uri) => `<link rel="stylesheet" href="${escapeAttr(uri)}" />`)
    .join('\n  ');
  const csp = [
    "default-src 'none'",
    `img-src ${assets.cspSource} data:`,
    `style-src ${assets.cspSource} 'unsafe-inline'`,
    `font-src ${assets.cspSource}`,
    `script-src ${assets.cspSource}`,
    "connect-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="${escapeAttr(csp)}" />
  <meta name="color-scheme" content="light dark" />
  <title>${title}</title>
  ${styles}
  <style>
    html, body { margin: 0; height: 100%; background: var(--vscode-editor-background, #1f1f1f); }
    #lat-boot { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center;
      justify-content: center; gap: 14px; color: var(--vscode-descriptionForeground, #9d9d9d);
      font: 12.5px/1.5 var(--vscode-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif); }
    #lat-boot .mark { width: 38px; height: 38px; border-radius: 11px;
      border: 1px solid color-mix(in srgb, var(--vscode-focusBorder, #0078d4) 45%, transparent);
      background: color-mix(in srgb, var(--vscode-focusBorder, #0078d4) 14%, transparent);
      display: flex; align-items: center; justify-content: center;
      color: var(--vscode-focusBorder, #0078d4); font-weight: 700; font-size: 16px; }
    #lat-boot .spin { width: 13px; height: 13px; border-radius: 50%;
      border: 1.5px solid color-mix(in srgb, currentColor 25%, transparent);
      border-top-color: var(--vscode-progressBar-background, #0078d4);
      animation: lat-boot-spin 0.8s linear infinite; }
    @keyframes lat-boot-spin { to { transform: rotate(360deg); } }
    #root:not(:empty) + #lat-boot { display: none; }
  </style>
</head>
<body>
  <div id="root"></div>
  <div id="lat-boot" role="status" aria-live="polite">
    <div class="mark">L</div>
    <div>${title}</div>
    <div class="spin"></div>
  </div>
  <script type="module" src="${escapeAttr(assets.scriptUri)}"></script>
</body>
</html>`;
}

export function renderMissingBuildHtml(message: string): string {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8" /><title>Lattice</title>
<style>body{font-family:-apple-system,sans-serif;background:#1f1f1f;color:#ccc;padding:32px;line-height:1.5}
code{background:#2b2b2b;padding:2px 6px;border-radius:4px}</style></head>
<body><h3>Lattice webview is not built</h3>
<p>${escapeHtml(message)}</p>
<p>Run <code>npm run build</code> in the <code>lattice</code> repository, then reopen this tool window.</p>
</body></html>`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

function escapeAttr(value: string): string {
  return escapeHtml(value);
}
