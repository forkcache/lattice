import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Reports whether the measured element is narrower than `width`.
 *
 * The width is measured from JS instead of a CSS container query: a query on
 * the panel root does not evaluate in every host webview, so the layout stayed
 * at its wide form inside a narrow editor panel.
 */
export function useNarrowPanel(width = 900): {
  ref: (element: HTMLElement | null) => void;
  narrow: boolean;
} {
  const [narrow, setNarrow] = useState(false);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback(
    (element: HTMLElement | null) => {
      observer.current?.disconnect();
      observer.current = null;
      if (!element) return;
      observer.current = new ResizeObserver(([entry]) => {
        if (entry) setNarrow(entry.contentRect.width < width);
      });
      observer.current.observe(element);
    },
    [width],
  );
  useEffect(() => () => observer.current?.disconnect(), []);
  return { ref, narrow };
}
