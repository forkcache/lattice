/**
 * Keeps the app hidden until the first frame that is safe to show.
 *
 * A webview can paint before its stylesheet and fonts are applied; that first
 * frame lays out against the wrong metrics and, because some measurements are
 * cached in React state, the damage stays until the view remounts. Hiding the
 * app (the splash stays visible) until the stylesheet and fonts are in place
 * makes the first visible frame the correct one.
 */
export function installBootGate(): void {
  if (document.body.dataset.booted === 'true') return;
  let revealed = false;
  const reveal = () => {
    if (revealed) return;
    revealed = true;
    document.body.dataset.booted = 'true';
  };
  // Two frames: one for the style recalculation, one for the paint.
  const afterPaint = () => requestAnimationFrame(() => requestAnimationFrame(reveal));
  // A font that lands after the first frame lays it out against the wrong metrics.
  void document.fonts.ready.then(afterPaint, afterPaint);
  // Never hold the splash on screen longer than a moment.
  window.setTimeout(reveal, 1200);
}
