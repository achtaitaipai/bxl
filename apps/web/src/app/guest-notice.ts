import { useCallback, useSyncExternalStore } from 'react';

/**
 * How long the guest notice stays quiet once it has been closed.
 *
 * A day, because what it says does not change and a reader who has read it has
 * read it — but it is a reminder rather than an announcement, and the fact it
 * carries only gets truer: the session it is about expires in seven.
 */
const SILENCE = 24 * 60 * 60 * 1000;

/** Namespaced like `pending-back-to`'s key — one browser, several apps. */
const KEY = 'baxel:guest-notice-dismissed-at';

/**
 * When the guest notice was last closed, and the way to close it.
 *
 * `localStorage` rather than `sessionStorage`: the point of the notice is that
 * this browser *is* the account, so what it remembers has to outlive the tab —
 * a reminder that came back with every new one would be the thing it is trying
 * not to be. Subscribed to rather than copied into state, so two tabs open on
 * the site agree the moment either one of them dismisses it.
 *
 * Modelled on `useStoredFlag` in `@repo/ui`, with one difference that matters:
 * the snapshot is the *stored string*, never the boolean below it.
 * `useSyncExternalStore` compares snapshots by identity to decide whether to
 * re-render, so a snapshot computed against `Date.now()` would be a new answer
 * on every call and React would loop on it. The arithmetic belongs out here,
 * where it runs once per render.
 */
export function useGuestNoticeSilence() {
  const dismissedAt = useSyncExternalStore(
    subscribe,
    () => read(),
    () => null,
  );

  const dismiss = useCallback(() => {
    const now = String(Date.now());
    memory = now;

    try {
      localStorage.setItem(KEY, now);
    } catch {
      // The in-memory copy is the whole fallback: quota full, or a storage the
      // browser refuses to write to. The notice stays closed for the session.
    }

    for (const listener of listeners) listener();
  }, []);

  const since = dismissedAt === null ? null : Date.now() - Number(dismissedAt);
  // `since < 0` is a clock moved backwards — a stamp from the future would
  // otherwise silence the notice until the machine caught up with it.
  const isSilenced = since !== null && since >= 0 && since < SILENCE;

  return [isSilenced, dismiss] as const;
}

const listeners = new Set<() => void>();

/** What a write is remembered in when storage refuses it. */
let memory: string | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  // `storage` only ever fires in the *other* tabs, which is why `dismiss`
  // notifies the set by hand.
  window.addEventListener('storage', listener);

  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** `null` for « never closed », which is also what an unreadable store gives. */
function read(): string | null {
  try {
    const stored = localStorage.getItem(KEY);

    // Anything that is not a number was not written by us. Treated as nothing
    // remembered rather than as a stamp, or `Number()` hands back a `NaN` the
    // comparisons above quietly answer `false` to — the right answer, by
    // accident, and only for as long as nobody reorders them.
    if (stored !== null && Number.isFinite(Number(stored))) return stored;
  } catch {
    // Fall through to the in-memory copy: `localStorage` throws on the getter
    // itself inside a blocked third-party frame.
  }

  return memory;
}
