import type { EditorTheme, TokenColorRule } from '@lattice/protocol';

export interface TokenStyle {
  foreground?: string;
  fontStyle?: string;
  fontWeight?: string;
}

/**
 * Prism token groups, and the TextMate scopes that colour the same code in the
 * editor. A group name becomes the `--lat-tok-<group>` CSS variable, so the
 * stylesheet keeps one rule per group and the theme only supplies the colour.
 */
export const TOKEN_SCOPES: Record<string, string[]> = {
  keyword: ['keyword', 'keyword.control', 'storage.type', 'storage.modifier', 'storage'],
  atrule: ['keyword.other.special-method', 'storage.type.annotation'],
  string: ['string', 'string.quoted.double', 'string.quoted.single', 'string.template'],
  number: ['constant.numeric', 'constant.language', 'constant.character', 'constant.other'],
  comment: ['comment', 'comment.line', 'comment.block', 'comment.block.documentation'],
  function: ['entity.name.function', 'support.function', 'variable.function', 'entity.name.function.member'],
  type: [
    'entity.name.type.class',
    'entity.name.type',
    'entity.name.class',
    'entity.name.type.namespace',
    'entity.name.namespace',
    'entity.other.inherited-class',
    'support.class',
    'support.type',
  ],
  property: [
    'variable.other.property',
    'variable.other.object.property',
    'variable.other.property.ts',
    'support.variable.property',
    'meta.object-literal.key',
    'variable.other',
  ],
  parameter: ['variable.parameter'],
  tag: ['entity.name.tag', 'support.class.component'],
  selector: ['meta.selector', 'entity.other.attribute-name.class'],
  regex: ['string.regexp'],
  title: ['markup.heading', 'entity.name.section'],
  list: ['markup.list'],
  operator: ['keyword.operator'],
  entity: ['constant.character.entity', 'punctuation.definition.entity'],
  meta: ['meta'],
  hr: ['meta.separator'],
  deleted: ['markup.deleted'],
  inserted: ['markup.inserted'],
};

/** Resolve every group against the theme's rules; empty when the theme is unknown. */
export function resolveTokenStyles(theme: EditorTheme | undefined): Record<string, TokenStyle> {
  const rules = theme?.tokenColors ?? [];
  const styles: Record<string, TokenStyle> = {};
  for (const [group, scopes] of Object.entries(TOKEN_SCOPES)) {
    styles[group] = matchStyle(scopes, rules);
  }
  return styles;
}

/**
 * Paint the token colours onto `:root`. The stylesheet reads each var with the
 * built-in palette as its fallback, so an unknown theme changes nothing.
 */
export function applyEditorTheme(theme: EditorTheme | undefined): void {
  if (typeof document === 'undefined') return;
  // Anything that is not a theme (an older host, an error payload) must not
  // wipe the colours the window already painted.
  if (theme !== undefined && !Array.isArray(theme.tokenColors)) return;
  const root = document.documentElement;
  for (const [group, style] of Object.entries(resolveTokenStyles(theme))) {
    setVar(root, `--lat-tok-${group}`, style.foreground);
    setVar(root, `--lat-tok-${group}-style`, style.fontStyle);
    setVar(root, `--lat-tok-${group}-weight`, style.fontWeight);
  }
  setVar(root, '--lat-tok-fg', theme?.foreground);
}

function setVar(root: HTMLElement, name: string, value: string | undefined): void {
  if (value) root.style.setProperty(name, value);
  else root.style.removeProperty(name);
}

/**
 * The rule that colours a token: a selector matches when it is a prefix of the
 * token's scope (`keyword` colours `keyword.operator`), the most specific
 * match wins, and a later rule wins a tie. Foreground and font style resolve
 * separately, so a bold-only rule cannot drop a colour.
 */
function matchStyle(scopes: string[], rules: TokenColorRule[]): TokenStyle {
  const best: { foreground?: { score: number; value: string }; font?: { score: number; value: string } } = {};
  for (const rule of rules) {
    const selectors = Array.isArray(rule.scope) ? rule.scope : rule.scope ? [rule.scope] : [];
    let score = -1;
    for (const selector of selectors) {
      for (const scope of scopes) score = Math.max(score, matchScore(selector, scope));
    }
    if (score < 0) continue;
    if (rule.foreground && (best.foreground === undefined || score >= best.foreground.score)) {
      best.foreground = { score, value: rule.foreground };
    }
    if (rule.fontStyle && (best.font === undefined || score >= best.font.score)) {
      best.font = { score, value: rule.fontStyle };
    }
  }
  const style = fontStyleOf(best.font?.value);
  return {
    ...(best.foreground ? { foreground: best.foreground.value } : {}),
    ...style,
  };
}

/** -1 when the selector does not match; higher means more specific. */
function matchScore(selector: string, scope: string): number {
  const words = selector.trim().toLowerCase().split(/\s+/);
  const topic = words[words.length - 1] ?? '';
  if (!topic) return -1;
  if (topic === '*') return 0;
  const selectorParts = topic.split('.');
  const scopeParts = scope.toLowerCase().split('.');
  let matched = 0;
  while (matched < selectorParts.length && selectorParts[matched] === scopeParts[matched]) matched += 1;
  // A selector longer than the scope is more specific than the token and does
  // not apply; `keyword` does apply to `keyword.operator`.
  if (matched !== selectorParts.length) return -1;
  return matched + (words.length > 1 ? 0.5 : 0);
}

function fontStyleOf(value: string | undefined): { fontStyle?: string; fontWeight?: string } {
  if (!value) return {};
  const words = value.toLowerCase().split(/\s+/);
  return {
    ...(words.includes('italic')
      ? { fontStyle: 'italic' }
      : words.includes('normal')
        ? { fontStyle: 'normal' }
        : {}),
    ...(words.includes('bold')
      ? { fontWeight: '700' }
      : words.includes('normal')
        ? { fontWeight: '400' }
        : {}),
  };
}
