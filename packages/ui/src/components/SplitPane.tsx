import { useEffect, useRef, useState, type ReactNode } from 'react';

export function SplitPane({
  direction = 'horizontal',
  first,
  second,
  initial = 280,
  min = 140,
  max = 900,
  className,
  storageKey,
}: {
  direction?: 'horizontal' | 'vertical';
  first: ReactNode;
  second: ReactNode;
  initial?: number;
  min?: number;
  max?: number;
  className?: string;
  /** Webview-local key: the divider position survives reloads and tab switches. */
  storageKey?: string;
}) {
  const [size, setSize] = useState(() => {
    if (!storageKey) return initial;
    try {
      const stored = Number(localStorage.getItem(storageKey));
      return Number.isFinite(stored) && stored >= min && stored <= max ? stored : initial;
    } catch {
      return initial;
    }
  });
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // A remembered size from a taller window can leave no room for the second
  // pane: clamp it to the container whenever that changes.
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const clamp = () => {
      const limit = direction === 'horizontal' ? element.clientWidth : element.clientHeight;
      if (limit <= 0) return;
      setSize((current) => Math.min(Math.max(min, current), Math.max(min, limit - min)));
    };
    clamp();
    const observer = new ResizeObserver(clamp);
    observer.observe(element);
    return () => observer.disconnect();
  }, [direction, min]);

  useEffect(() => {
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, String(Math.round(size)));
    } catch {
      // A restricted webview can refuse storage; the size still works for the session.
    }
  }, [size, storageKey]);

  useEffect(() => {
    if (!dragging) return;
    const move = (event: PointerEvent) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const raw = direction === 'horizontal' ? event.clientX - rect.left : event.clientY - rect.top;
      const limit = direction === 'horizontal' ? rect.width : rect.height;
      setSize(Math.min(Math.max(min, raw), Math.min(max, limit - min)));
    };
    const up = () => setDragging(false);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [dragging, direction, min, max]);

  return (
    <div
      ref={containerRef}
      className={`lat-split ${direction === 'vertical' ? 'vertical' : ''} ${className ?? ''}`}
    >
      <div
        className="lat-split-first"
        style={direction === 'horizontal' ? { width: size } : { height: size }}
      >
        {first}
      </div>
      <div
        className={`lat-resizer ${direction === 'vertical' ? 'vertical' : ''} ${dragging ? 'dragging' : ''}`}
        role="separator"
        aria-orientation={direction === 'horizontal' ? 'vertical' : 'horizontal'}
        onPointerDown={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDoubleClick={() => setSize(initial)}
      />
      <div className="lat-split-second">{second}</div>
    </div>
  );
}
