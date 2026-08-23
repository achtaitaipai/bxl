import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from '@repo/i18n/react';

import { sessionQueryOptions } from '#/features/auth/api/session';
import { useSignInAnonymous } from '#/features/auth/api/sign-in-anonymous';

/**
 * A session, opened on the spot for whoever does not have one.
 *
 * This is the door, moved. It used to be a page: every gesture the server
 * refuses without a session — drawing, liking, taking a drawing up — was
 * fronted by a guard that sent the visitor to `/sign-in`, where the answer
 * most of them wanted was the second button, « continue as a guest ». That is
 * a screen and a click asked at the moment somebody has just decided to do
 * something, to obtain a row they were always going to be given.
 *
 * So the row is opened by the gesture instead. Nothing is asked, nothing is
 * navigated to, and — the reason this shape works at all — the page never
 * leaves: Google is a round trip through another origin, and a drawing in an
 * unsaved artboard does not survive one. An anonymous sign-in is a single
 * request against our own API, so what the visitor was in the middle of is
 * still there when it lands.
 *
 * `/sign-in` keeps the one job it is good at: turning a guest into somebody
 * who can come back on another machine. It is offered from the header, and the
 * upgrade screen already promises that the drawings come along.
 *
 * ## Three answers, not two
 *
 * The session is read straight off `sessionQueryOptions` rather than through
 * `getSession`, and the difference is the whole of what this hook has to get
 * right. `getSession` answers `null` for a read it could not make — the right
 * answer for a guard, whose worst case is showing the sign-in page to somebody
 * who was signed in all along. Here the worst case is a row.
 *
 * Better Auth refuses a second `/sign-in/anonymous` only when the session it
 * finds is *already* anonymous. It does not refuse one over a real account: it
 * mints a fresh guest and replaces the cookie. So « I could not tell » read as
 * « nobody is here » would take a reader signed in with Google — one failed
 * `get-session` away, a blip or a 502 — and quietly swap their account for a
 * guest, on a click that was meant to be a like.
 *
 * A read that throws is therefore its own answer, and the one thing it does not
 * lead to is a sign-in. `retry: 1` on the query means it has already been asked
 * twice by then.
 *
 * ## What the callers get
 *
 * The reason, or nothing — `null` when there is a session, opened by the call
 * if there was not one. A returned value rather than a throw, because every
 * caller is a gesture in mid-flight and all any of them can do with a refusal
 * is not proceed and say so where the button is.
 *
 * The reason rather than a boolean, and it is the guest limiter that decides
 * it: `/sign-in/anonymous` allows twenty per window per address, and what
 * Better Auth answers a twenty-first with is « try again in 43 seconds » —
 * which is the whole of what the reader can act on. A boolean leaves each
 * button to invent a sentence of its own, and every one of them would be
 * « something went wrong ».
 *
 * So the wording comes from here, already translated, and the sentence *around*
 * it belongs to whoever owns the button — the fiche says « Could not vote: … ».
 * It travels as the call's own answer rather than as state on this hook, which
 * is what keeps it the failure of the press that is holding it: two controls
 * may share one `useEnsureSession`, and a reason left in state outlives the
 * gesture it belongs to.
 *
 * A visitor who already has a session pays a cache lookup and no request —
 * which is every call after the first. That entry is up to five minutes stale,
 * exactly as it is for the route guards: a cookie revoked in the meantime is
 * believed here and refused by the server, which is what `watchSessionExpiry`
 * is for.
 *
 * Only the shell may call this — it reads `features/auth`, which a feature
 * never does. A feature that needs it is handed the function; see
 * `LikeButton`.
 */
export function useEnsureSession() {
  const queryClient = useQueryClient();
  const { t } = useTranslations();
  const { mutateAsync, isPending } = useSignInAnonymous();

  const ensure = useCallback(async (): Promise<string | null> => {
    let session;
    try {
      session = await queryClient.ensureQueryData(sessionQueryOptions);
    } catch {
      return t('auth.session.unreadable');
    }

    if (session) return null;

    try {
      await mutateAsync();

      return null;
    } catch (error) {
      // Worded already, when there is a wording: `authErrorMessage` answers a
      // 429 with the delay it read off `X-Retry-After` and *everything else
      // with the empty string*, the caller owning that fallback so it stays
      // screen-specific. Which makes the `||` load-bearing rather than
      // defensive — without it a refused sign-in returns a falsy reason, reads
      // as a session to every caller, and lets a vote leave that the server
      // will answer with a 401.
      //
      // The same fallback the sign-in form gives the same mutation.
      return (
        (error instanceof Error && error.message) ||
        t('auth.signIn.guestFailed')
      );
    }
  }, [queryClient, mutateAsync, t]);

  return { ensure, isPending };
}
