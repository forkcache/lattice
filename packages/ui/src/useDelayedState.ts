import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * A value that only lands once nothing has been scheduled for `delay`.
 *
 * `cancel` drops a pending change without touching the current value, so a
 * caller can tell a single click from the first half of a double click;
 * `clear` drops it and empties the value.
 */
export function useDelayedState<T>(delay = 200): {
  value: T | null;
  schedule: (next: T) => void;
  cancel: () => void;
  clear: () => void;
} {
  const [value, setValue] = useState<T | null>(null);
  const timer = useRef(0);
  const cancel = useCallback(() => window.clearTimeout(timer.current), []);
  const schedule = useCallback(
    (next: T) => {
      cancel();
      timer.current = window.setTimeout(() => setValue(next), delay);
    },
    [cancel, delay],
  );
  const clear = useCallback(() => {
    cancel();
    setValue(null);
  }, [cancel]);
  // Drop a change that is still pending when the caller unmounts.
  useEffect(() => cancel, [cancel]);
  return { value, schedule, cancel, clear };
}
