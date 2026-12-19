export type ThemeKind = 'dark' | 'light' | 'high-contrast';

/**
 * One entry of a VS Code theme's `tokenColors`: a TextMate scope selector and
 * the style it gives the tokens that match it.
 */
export interface TokenColorRule {
  /** A selector or a list of selectors; each may be a dotted scope prefix. */
  scope?: string | string[];
  foreground?: string;
  /** Free-form TextMate value: `italic`, `bold`, `italic underline`, … */
  fontStyle?: string;
}

/**
 * The parts of the active editor theme the tool windows need to colour code the
 * way the editor does. Read by the host from the theme file, because the
 * extension API exposes no token colours.
 */
export interface EditorTheme {
  name?: string;
  kind: ThemeKind;
  /** `editor.foreground`, the colour of plain code. */
  foreground?: string;
  /** `editor.background`; the webview compares it with its own to confirm the match. */
  background?: string;
  tokenColors: TokenColorRule[];
}
