import { useEffect, useState } from 'react';

/** View preferences survive panel close and reloads via webview storage. */
export function usePersistentState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage can be unavailable in restricted webviews; the value still works for the session.
    }
  }, [key, value]);

  return [value, setValue] as const;
}
