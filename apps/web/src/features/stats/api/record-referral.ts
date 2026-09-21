import { useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { referrerHost } from '@repo/contract/stats';

import { trpc } from '#/lib/trpc';

/** Per tab rather than per browser: a new tab is a new arrival. */
const KEY = 'baxel:referral';

/**
 * Counts the site this tab arrived from, if it arrived from one.
 *
 * Read off `document.referrer` rather than off the request on the server: the
 * app is served as static files, and the call below goes from the app to the
 * API, whose `Referer` is the app itself. The browser is the only one that
 * still knows where the visitor was before.
 *
 * Once per page load, and not again for a reload: a reloaded tab keeps its
 * referrer, and would otherwise count the same link each time. What the tab
 * remembers is the referrer it sent, so a second link followed into the same
 * tab later still counts.
 */
export function useRecordReferral() {
  const { mutate } = useMutation(trpc.stats.recordReferral.mutationOptions());

  useEffect(() => {
    const referrer = document.referrer;
    const host = referrerHost(referrer);
    if (host === null || host === referrerHost(location.href)) return;
    if (read() === referrer) return;

    // Written before the request, for the reason `record-visit` gives.
    write(referrer);
    mutate({ host }, { onError: () => write(null) });
  }, [mutate]);
}

/** For a tab whose storage refuses the write — see `record-visit`. */
let memory: string | null = null;

function read(): string | null {
  try {
    return sessionStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

function write(referrer: string | null) {
  memory = referrer;

  try {
    if (referrer === null) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, referrer);
  } catch {
    // The in-memory copy above is the whole fallback.
  }
}
