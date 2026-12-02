import { useCallback, useSyncExternalStore } from 'react';

/**
 * A boolean remembered across reloads, for a preference that belongs to the
 * person rather than to the value being edited: the sprite is the form's data,
 * the rules overlay is only how someone likes to look at it — and the feed's
 * filters are in the address, whether their sidebar is folded is not.
 *
 * `localStorage` is the store, subscribed to rather than copied into state, so
 * every component reading the same key moves together — two editors side by
 * side would otherwise disagree until the next reload. The snapshot is read on
 * each render, which is one `getItem` and no cache to invalidate.
 *
 * Every access is guarded: `localStorage` throws on the getter itself inside a
 * blocked third-party frame, and on `setItem` when the quota is full. A browser
 * that refuses it falls back to the in-memory copy below, which keeps the
 * toggle working for the session and forgets the choice at the next reload.
 */
export function useStoredFlag(key: string, defaultValue: boolean) {
  const flag = useSyncExternalStore(
    subscribe,
    () => read(key) ?? defaultValue,
    () => defaultValue,
  );

  const store = useCallback(
    (next: boolean) => {
      memory.set(key, next);

      try {
        localStorage.setItem(key, String(next));
      } catch {
        // The in-memory copy is the whole fallback.
      }

      for (const listener of listeners) listener();
    },
    [key],
  );

  return [flag, store] as const;
}

const listeners = new Set<() => void>();

/** The fallback store, and what a write is remembered in when storage refuses. */
const memory = new Map<string, boolean>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab writing the same key is heard here and nowhere else — `storage`
  // never fires in the tab that did the writing, which is why a local write has
  // to notify the set by hand.
  window.addEventListener('storage', listener);

  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** `null` for "nothing remembered", which is also what an unreadable store gives. */
function read(key: string): boolean | null {
  try {
    const stored = localStorage.getItem(key);

    if (stored !== null) return stored === 'true';
  } catch {
    // Fall through to the in-memory copy.
  }

  return memory.get(key) ?? null;
}
