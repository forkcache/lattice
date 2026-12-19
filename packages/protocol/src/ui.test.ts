import { describe, expect, it } from 'vitest';
import { DEFAULT_UI_CONFIG, normalizeUiConfig } from './ui';

describe('normalizeUiConfig', () => {
  it('falls back to defaults for an empty input', () => {
    expect(normalizeUiConfig()).toEqual(DEFAULT_UI_CONFIG);
    expect(normalizeUiConfig(null)).toEqual(DEFAULT_UI_CONFIG);
  });

  it('replaces NaN and out-of-range numbers instead of passing them through', () => {
    expect(normalizeUiConfig({ typeScale: Number.NaN }).typeScale).toBe(1);
    expect(normalizeUiConfig({ radius: Number.NaN }).radius).toBe(6);
    expect(normalizeUiConfig({ typeScale: 9 }).typeScale).toBe(1.4);
    expect(normalizeUiConfig({ typeScale: 0 }).typeScale).toBe(0.85);
    expect(normalizeUiConfig({ radius: -4 }).radius).toBe(0);
    expect(normalizeUiConfig({ radius: 40 }).radius).toBe(12);
  });

  it('trims a font override and keeps the empty default', () => {
    expect(normalizeUiConfig({ fontFamily: '  Inter  ' }).fontFamily).toBe('Inter');
    expect(normalizeUiConfig({ fontFamily: 7 as never }).fontFamily).toBe('');
    expect(normalizeUiConfig().fontFamily).toBe('');
  });

  it('ignores an unknown density and keeps booleans typed', () => {
    const config = normalizeUiConfig({
      density: 'tiny' as never,
      motion: 0 as never,
      zebra: true,
      monoValues: false,
    });
    expect(config.density).toBe('comfortable');
    expect(config.motion).toBe(true);
    expect(config.zebra).toBe(true);
    expect(config.monoValues).toBe(false);
  });
});
