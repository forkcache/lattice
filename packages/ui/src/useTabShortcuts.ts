import { useEffect, useRef } from 'react';

/** The only tab fields the shortcuts need. */
export interface ShortcutTab {
  id: string;
  closable?: boolean;
}

export interface TabShortcutHandlers {
  tabs: () => ShortcutTab[];
  activeTabId: () => string | null;
  activateTab: (id: string) => void;
  closeTab: (id: string) => void;
}

/**
 * Panel-wide keyboard shortcuts: ⌘/Ctrl+W closes the active tab, ⌘/Ctrl+1–9
 * switches to the tab in that position and ⌘/Ctrl+F focuses the header search.
 * The handlers read the store on demand, so the listener mounts once.
 */
export function useTabShortcuts(handlers: TabShortcutHandlers): void {
  const latest = useRef(handlers);
  latest.current = handlers;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      const { tabs, activeTabId, activateTab, closeTab } = latest.current;
      const key = event.key.toLowerCase();
      if (key === 'w') {
        const tab = tabs().find((item) => item.id === activeTabId());
        if (!tab?.closable) return;
        event.preventDefault();
        closeTab(tab.id);
      } else if (/^[1-9]$/.test(event.key)) {
        const target = tabs()[Number(event.key) - 1];
        if (!target) return;
        event.preventDefault();
        activateTab(target.id);
      } else if (key === 'f') {
        const input = document.querySelector<HTMLInputElement>('.lat-search input');
        if (!input) return;
        event.preventDefault();
        input.focus();
        input.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
