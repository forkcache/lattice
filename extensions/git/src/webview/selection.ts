import { useCallback, useMemo, useState } from 'react';

export interface MultiSelectModifiers {
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
}

/**
 * Multi-row selection shared by the commit list and the changed-files list:
 * click selects one row, Cmd/Ctrl-click toggles, Shift-click selects a range
 * from the anchor, and Cmd/Ctrl+A selects every visible row. Keys are matched
 * against the ordered list on every action so a filtered list never keeps
 * hidden rows in the selection copy.
 */
export function useMultiSelect() {
  const [keys, setKeys] = useState<Set<string>>(() => new Set());
  const [anchor, setAnchor] = useState<string | null>(null);

  const toggle = useCallback((key: string) => {
    setKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
    setAnchor(key);
  }, []);

  const rangeTo = useCallback(
    (key: string, ordered: string[], fallbackAnchor?: string | null) => {
      // Keyboard navigation passes the currently open commit as the origin so
      // the first Shift+Arrow extends from it instead of selecting a lone row.
      const candidate = anchor && ordered.includes(anchor) ? anchor : fallbackAnchor;
      const start = candidate && ordered.includes(candidate) ? candidate : key;
      const from = ordered.indexOf(start);
      const to = ordered.indexOf(key);
      if (from === -1 || to === -1) {
        setKeys(new Set([key]));
        setAnchor(key);
        return;
      }
      const [low, high] = from <= to ? [from, to] : [to, from];
      setKeys(new Set(ordered.slice(low, high + 1)));
      setAnchor(start);
    },
    [anchor],
  );

  const clickRow = useCallback(
    (event: MultiSelectModifiers, key: string, ordered: string[]) => {
      if (event.shiftKey) {
        rangeTo(key, ordered);
        return;
      }
      if (event.metaKey || event.ctrlKey) {
        toggle(key);
        return;
      }
      setKeys(new Set());
      setAnchor(key);
    },
    [rangeTo, toggle],
  );

  const selectAll = useCallback((ordered: string[]) => {
    setKeys(new Set(ordered));
    setAnchor((current) => current ?? ordered[0] ?? null);
  }, []);

  const addMany = useCallback((next: string[]) => {
    setKeys((current) => {
      const merged = new Set(current);
      for (const key of next) merged.add(key);
      return merged;
    });
  }, []);

  const removeMany = useCallback((next: string[]) => {
    const drop = new Set(next);
    setKeys((current) => {
      const nextKeys = new Set([...current].filter((key) => !drop.has(key)));
      return nextKeys.size === current.size ? current : nextKeys;
    });
  }, []);

  const clear = useCallback(() => {
    setKeys(new Set());
    setAnchor(null);
  }, []);

  const isSelected = useCallback((key: string) => keys.has(key), [keys]);

  const orderedSelected = useCallback((ordered: string[]) => ordered.filter((key) => keys.has(key)), [keys]);

  return useMemo(
    () => ({
      selected: keys,
      count: keys.size,
      anchor,
      isSelected,
      toggle,
      setAnchor,
      rangeTo,
      clickRow,
      selectAll,
      addMany,
      removeMany,
      clear,
      orderedSelected,
    }),
    [
      keys,
      anchor,
      isSelected,
      toggle,
      rangeTo,
      clickRow,
      selectAll,
      addMany,
      removeMany,
      clear,
      orderedSelected,
    ],
  );
}

export type MultiSelect = ReturnType<typeof useMultiSelect>;
