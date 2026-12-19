import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import {
  collectStyleFiles,
  findManifestEntry,
  renderMissingBuildHtml,
  renderWebviewHtml,
  type ManifestChunk,
} from '@lattice/protocol';

export function getWebviewHtml(webview: vscode.Webview, extensionUri: vscode.Uri, title: string): string {
  const dist = vscode.Uri.joinPath(extensionUri, 'dist', 'webview');
  const manifestPath = path.join(dist.fsPath, '.vite', 'manifest.json');
  try {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, ManifestChunk>;
    const { entryKey, entry } = findManifestEntry(manifest);
    return renderWebviewHtml({
      cspSource: webview.cspSource,
      scriptUri: webview.asWebviewUri(vscode.Uri.joinPath(dist, entry.file)).toString(),
      styleUris: collectStyleFiles(manifest, entryKey).map((file) =>
        webview.asWebviewUri(vscode.Uri.joinPath(dist, file)).toString(),
      ),
      title,
    });
  } catch (error) {
    return renderMissingBuildHtml(error instanceof Error ? error.message : String(error));
  }
}
