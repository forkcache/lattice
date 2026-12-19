import { useEffect, useRef } from 'react';

/**
 * Calls `onEscape` while Escape is pressed and `active` is true.
 *
 * Dialog, tooltip and popover convention: the panel that is open dismisses
 * itself on Escape. The listener mounts once per active spell, so a panel that
 * re-renders while open does not re-subscribe.
 */
export function useEscapeKey(active: boolean, onEscape: () => void): void {
  const latest = useRef(onEscape);
  latest.current = onEscape;

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') latest.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);
}
