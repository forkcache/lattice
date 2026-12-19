import { normalizeUiConfig, type UiConfig } from '@lattice/protocol';

interface UiMetrics {
  row: number;
  rowTall: number;
  toolbar: number;
  header: number;
  tabstrip: number;
  status: number;
}

const DENSITY: Record<UiConfig['density'], UiMetrics> = {
  compact: { row: 23, rowTall: 27, toolbar: 34, header: 42, tabstrip: 33, status: 22 },
  comfortable: { row: 26, rowTall: 30, toolbar: 38, header: 46, tabstrip: 36, status: 24 },
  roomy: { row: 30, rowTall: 34, toolbar: 42, header: 50, tabstrip: 40, status: 26 },
};

let active: UiConfig = normalizeUiConfig();
let metrics: UiMetrics = DENSITY.comfortable;

const UI_FALLBACK =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const MONO_FALLBACK =
  'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';

/**
 * The theme may define these variables as empty strings; var() then skips the
 * declared fallback and the browser drops to its default serif. Resolve them
 * here and always append a generic family.
 */
function resolveFont(value: string, fallback: string, generic: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed === '""' || trimmed === "''") return fallback;
  return trimmed.toLowerCase().includes(generic) ? trimmed : `${trimmed}, ${fallback}`;
}

function themeVar(name: string): string {
  return getComputedStyle(document.body).getPropertyValue(name);
}

/** Writes appearance settings onto the document as CSS variables. */
export function applyUiConfig(input?: Partial<UiConfig> | null): UiConfig {
  active = normalizeUiConfig(input);
  metrics = DENSITY[active.density];

  const style = document.documentElement.style;
  style.setProperty(
    '--lat-mono',
    resolveFont(themeVar('--vscode-editor-font-family'), MONO_FALLBACK, 'monospace'),
  );
  const fontFamily = resolveFont(
    active.fontFamily || themeVar('--vscode-font-family'),
    UI_FALLBACK,
    'sans-serif',
  );
  style.setProperty('--lat-font', fontFamily);
  style.setProperty('--lat-row', `${metrics.row}px`);
  style.setProperty('--lat-row-tall', `${metrics.rowTall}px`);
  style.setProperty('--lat-toolbar', `${metrics.toolbar}px`);
  style.setProperty('--lat-header', `${metrics.header}px`);
  style.setProperty('--lat-tabstrip', `${metrics.tabstrip}px`);
  style.setProperty('--lat-status', `${metrics.status}px`);
  style.setProperty('--lat-type-scale', String(active.typeScale));
  style.setProperty('--lat-radius', `${active.radius}px`);
  applyAccent(style, active.accent);
  const animate =
    active.motion &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
    !document.body.classList.contains('vscode-reduce-motion');
  style.setProperty('--lat-fast', animate ? '120ms' : '0ms');
  style.setProperty('--lat-med', animate ? '180ms' : '0ms');
  style.setProperty(
    '--lat-zebra-bg',
    active.zebra ? 'color-mix(in srgb, var(--lat-fg) 3%, transparent)' : 'transparent',
  );
  style.setProperty('--lat-value-font', active.monoValues ? 'var(--lat-mono)' : 'var(--lat-font)');
  return active;
}

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  const full =
    value.length === 3
      ? value
          .split('')
          .map((part) => part + part)
          .join('')
      : value;
  return [0, 2, 4].map((index) => parseInt(full.slice(index, index + 2), 16)) as [number, number, number];
}

/** WCAG relative luminance, used to pick black or white text on the accent. */
function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * A custom accent overrides the theme's focus/selection/primary trio. An empty
 * value clears the inline overrides so the editor theme shows through again.
 */
function applyAccent(style: CSSStyleDeclaration, accent: string): void {
  const keys = ['--lat-accent', '--lat-accent-bg', '--lat-accent-bg-hover', '--lat-accent-fg'];
  if (!accent) {
    for (const key of keys) style.removeProperty(key);
    return;
  }
  style.setProperty('--lat-accent', accent);
  style.setProperty('--lat-accent-bg', accent);
  style.setProperty('--lat-accent-bg-hover', `color-mix(in srgb, ${accent} 86%, #000000)`);
  style.setProperty('--lat-accent-fg', luminance(accent) > 0.55 ? '#111111' : '#ffffff');
}

export function uiMetrics(): UiMetrics {
  return metrics;
}
