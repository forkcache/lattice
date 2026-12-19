import { useEffect, useState } from 'react';

/** True only once `active` has stayed true for `delay`, so quick work never flashes. */
export function useDelayedFlag(active: boolean, delay = 200): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!active) {
      setVisible(false);
      return;
    }
    const timer = setTimeout(() => setVisible(true), delay);
    return () => clearTimeout(timer);
  }, [active, delay]);
  return visible;
}
