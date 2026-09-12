import { useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { statsDay } from '@repo/contract/stats';

import { trpc } from '#/lib/trpc';

/** Namespaced like `guest-notice`'s key — one browser, several apps. */
const KEY = 'baxel:last-visit-day';

/**
 * Counts this browser once per day it opens the app.
 *
 * What the browser remembers is the last day it was counted and nothing else,
 * so the server never has to tell one visitor from another — see `dailyVisit`.
 * Checked again whenever the tab comes back into view, so a tab left open
 * across midnight is counted on the day it is next looked at.
 *
 * The day is written *before* the request rather than on its success, which is
 * what keeps StrictMode's second effect in development from counting the same
 * visit twice; a failed request takes it back, and the next look retries.
 */
export function useRecordVisit() {
  const { mutate } = useMutation(trpc.stats.recordVisit.mutationOptions());

  useEffect(() => {
    const record = () => {
      if (document.visibilityState !== 'visible') return;

      const today = statsDay();
      const last = read();
      if (last === today) return;

      write(today);
      // A day remembered is a day this browser was counted on before, which is
      // all « returning » means here. On failure the day it had goes back, so
      // the retry is still told the truth about it.
      mutate({ returning: last !== null }, { onError: () => write(last) });
    };

    record();
    document.addEventListener('visibilitychange', record);

    return () => document.removeEventListener('visibilitychange', record);
  }, [mutate]);
}

/**
 * What a write is remembered in when storage refuses it — a private window, a
 * blocked frame. That browser is then counted once per page load rather than
 * once per day, which over-counts a little rather than not at all.
 */
let memory: string | null = null;

function read(): string | null {
  try {
    return localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

function write(day: string | null) {
  memory = day;

  try {
    if (day === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, day);
  } catch {
    // The in-memory copy above is the whole fallback.
  }
}
