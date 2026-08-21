import { useState } from 'react';
import { Link, useLocation } from '@tanstack/react-router';
import { Button, FormCard } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useSession } from '#/features/auth/api/session';
import { useSignInAnonymous } from '#/features/auth/api/sign-in-anonymous';
import { useSignInGoogle } from '#/features/auth/api/sign-in-google';

type SignInFormProps = {
  /**
   * Where to land once the session is live — the route decides.
   *
   * The guest button alone calls it. Google never does: it leaves the page for
   * an origin of its own and the browser comes back to whichever address was
   * handed to Better Auth, so there is no moment in this tab where a session has
   * just appeared. See `useSignInGoogle`.
   */
  onSuccess: () => void | Promise<void>;
  /** The `?redirect=` the route arrived with, handed on to Better Auth. */
  redirect?: string;
  /**
   * The `?error=` a failed callback comes back with. A code, not a sentence —
   * it is not shown, only taken as « the round trip failed ». See
   * `auth-error.ts`.
   */
  failed?: boolean;
};

/**
 * One button, and the guest door beside it.
 *
 * There is no form left in this form: no fields, no password, no second page to
 * create an account on. Signing in with Google *is* the account creation, which
 * is why the terms sit under that button rather than on a sign-up screen that no
 * longer exists — `consent` is the slot `FormCard` keeps for what pressing the
 * button commits to.
 */
export function SignInForm({ onSuccess, redirect, failed }: SignInFormProps) {
  const { t } = useTranslations();
  const signInGoogle = useSignInGoogle();
  const signInAnonymous = useSignInAnonymous();
  // Not this page but the one behind it, on its way through the round trip.
  // The address travels in `?redirect=`; this rides on the entry, and Google is
  // where an entry stops surviving — see `pending-back-to`.
  const from = useLocation({ select: (location) => location.state.from });
  // The route lets a guest back onto this page so they can upgrade to a real
  // account — but signing in anonymously twice is a 400, so no button for them.
  const { data: session } = useSession();
  const isGuest = Boolean(session?.user.isAnonymous);

  const pending = signInGoogle.isPending || signInAnonymous.isPending;
  // Which door was last tried, and so which failure the alert is about. Reading
  // the three in a fixed order would leave the oldest of them on screen: `?error=`
  // rides on the address and nothing ever clears it, so a guest sign-in that
  // failed after a cancelled round trip through Google would be answered with
  // Google's sentence — and a second press of the Google button would show the
  // first press's failure for as long as it was in flight.
  const [attempted, setAttempted] = useState<'landing' | 'google' | 'guest'>(
    'landing',
  );

  // Better Auth does not always fill the message in; fall back to our own.
  const failure = {
    // Nothing pressed yet, so the alert speaks for the landing: a callback that
    // came back with `?error=` instead of with a session.
    landing: failed && t('auth.signIn.googleFailed'),
    google:
      signInGoogle.error &&
      (signInGoogle.error.message || t('auth.signIn.googleFailed')),
    guest:
      signInAnonymous.error &&
      (signInAnonymous.error.message || t('auth.signIn.guestFailed')),
  };

  return (
    <FormCard
      title={t('auth.signIn.title')}
      description={t('auth.signIn.description')}
      submitLabel={t('auth.signIn.google')}
      pendingLabel={t('common.pending')}
      pending={pending}
      error={failure[attempted]}
      // A submit rather than a plain button, so the keyboard reaches it the way
      // it reached the fields that used to be here.
      onSubmit={(event) => {
        event.preventDefault();
        setAttempted('google');
        signInGoogle.mutate({ redirect, from });
      }}
      // Stated rather than ticked: the terms bind whoever creates an account,
      // so a checkbox would be a box every visitor has to tick before the only
      // button on the screen works. What it has to be is legible at the moment
      // the account is created — which is now this button, since there is no
      // sign-up screen left for it to sit on. It qualifies the Google button
      // alone: the guest door below opens no account and binds nobody.
      //
      // And it is not what licenses a drawing — the terms bind an account, and
      // a drawing is released by the gesture that publishes it, one sprite at a
      // time. A visitor drawing as a guest never presses this button at all,
      // which is why `LicenseNotice` stands beside every publish button rather
      // than here.
      consent={
        <p className="text-xs text-muted-foreground">
          {t('auth.signIn.terms')}{' '}
          <Link to="/terms" className="text-foreground hover:underline">
            {t('auth.signIn.termsLink')}
          </Link>
        </p>
      }
      secondary={
        !isGuest && (
          <Button
            // Inside the <form>; without this it would submit it.
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => {
              setAttempted('guest');
              signInAnonymous.mutate(undefined, {
                onSuccess: () => void onSuccess(),
              });
            }}
          >
            {t('auth.signIn.guest')}
          </Button>
        )
      }
    />
  );
}
