import { describe, expect, it } from 'vitest';
import type { EditorTheme } from '@lattice/protocol';
import { resolveTokenStyles } from './themeTokens';

function theme(tokenColors: EditorTheme['tokenColors']): EditorTheme {
  return { kind: 'dark', foreground: '#d4d4d4', tokenColors };
}

describe('resolveTokenStyles', () => {
  it('colours a group from the rule whose scope matches', () => {
    const styles = resolveTokenStyles(
      theme([
        { scope: 'keyword', foreground: '#c586c0' },
        { scope: 'string', foreground: '#ce9178' },
        { scope: 'comment', foreground: '#6a9955', fontStyle: 'italic' },
      ]),
    );
    expect(styles.keyword).toEqual({ foreground: '#c586c0' });
    expect(styles.string!.foreground).toBe('#ce9178');
    expect(styles.comment).toEqual({ foreground: '#6a9955', fontStyle: 'italic' });
  });

  it('prefers the more specific selector and lets a later rule break a tie', () => {
    const styles = resolveTokenStyles(
      theme([
        { scope: 'keyword', foreground: '#111111' },
        { scope: 'keyword.operator', foreground: '#222222' },
        { scope: 'entity.name.function', foreground: '#333333' },
        { scope: 'entity.name.function', foreground: '#444444' },
      ]),
    );
    expect(styles.operator!.foreground).toBe('#222222');
    expect(styles.keyword!.foreground).toBe('#111111');
    expect(styles.function!.foreground).toBe('#444444');
  });

  it('does not apply a selector more specific than the token scope', () => {
    const styles = resolveTokenStyles(
      theme([
        { scope: 'keyword', foreground: '#111111' },
        { scope: 'keyword.operator.assignment', foreground: '#999999' },
      ]),
    );
    expect(styles.operator!.foreground).toBe('#111111');
  });

  it('keeps a colour when another rule only sets the font style', () => {
    const styles = resolveTokenStyles(
      theme([
        { scope: 'variable.parameter', foreground: '#9cdcfe' },
        { scope: 'variable', fontStyle: 'italic' },
      ]),
    );
    expect(styles.parameter).toEqual({ foreground: '#9cdcfe', fontStyle: 'italic' });
  });

  it('reads a scope list and a multi-word selector', () => {
    const styles = resolveTokenStyles(
      theme([
        { scope: ['constant.numeric', 'constant.language'], foreground: '#b5cea8' },
        { scope: 'meta.function entity.name.function', foreground: '#dcdcaa' },
      ]),
    );
    expect(styles.number!.foreground).toBe('#b5cea8');
    expect(styles.function!.foreground).toBe('#dcdcaa');
  });

  it('translates bold and italic font styles into css values', () => {
    const styles = resolveTokenStyles(
      theme([{ scope: 'markup.heading', fontStyle: 'italic bold underline' }]),
    );
    expect(styles.title).toEqual({ fontStyle: 'italic', fontWeight: '700' });
  });

  it('leaves every group empty when the theme is unknown', () => {
    const styles = resolveTokenStyles(undefined);
    expect(Object.values(styles).every((style) => Object.keys(style).length === 0)).toBe(true);
  });
});
