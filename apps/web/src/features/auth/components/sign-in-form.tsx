import { useState } from 'react';
import { Link, useLocation } from '@tanstack/react-router';
import { AvatarView, Button, ErrorText } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useSignInAnonymous } from '#/features/auth/api/sign-in-anonymous';
import { useSignInGoogle } from '#/features/auth/api/sign-in-google';
import { FaceReel } from '#/features/auth/components/face-reel';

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
  /**
   * …and the one code among them worth telling apart.
   *
   * Every other failure Better Auth sends back names something to grep the log
   * for — `unable_to_get_user_info` is not a sentence to show anybody — so the
   * page words them all as « we asked Google and it did not work ». That answer
   * is wrong exactly once: for somebody whose account has been closed, it says
   * « try again » forever.
   */
  banned?: boolean;
  /**
   * The face and address a guest already wears — and the whole of what tells
   * this component which of its two states it is in.
   *
   * Handed down rather than looked up, because `features/auth` may not read
   * `features/profile` — see the dependency rules in the app's README. The route
   * is the seam, the way `AppHeader` is for the header's own account menu, and
   * it awaits the query so this arrives with the first render rather than a
   * round trip into it.
   *
   * Here exactly when the reader is a guest, which is why nothing below reads
   * the session as well: every guest has a profile — the anonymous plugin opens
   * a real `user` row and `createProfile` runs for it like any other — the route
   * sends every other session away, and signed out the query answers null. A
   * second answer to the same question would only be free to disagree with this
   * one.
   */
  guest?: { handle: string; avatar: { pixels: string | null; seed: number } };
};

/**
 * The door, and the drawing beside it.
 *
 * There is no form left in this form: no fields, no password, no second page to
 * create an account on. What is left is one submit button, so the layout stopped
 * being a card with a heading over a stack of inputs — that shape was built for
 * the email and password this app no longer has, and a card holding a single
 * button is a box drawn around nothing.
 *
 * So the screen is laid out as the rest of the site is: full width, a drawing
 * carrying the only colour on it, and a mono label under the drawing saying what
 * it is. It is the one page here that never had a sprite on it, on a site whose
 * whole subject is sprites.
 *
 * **The display face is spent here rather than on `/welcome`.** Each screen is
 * allowed one loud thing. This one has nothing to be loud about but its own
 * name, so the heading takes it; the next screen has the reader's own drawing,
 * so its heading steps back to a mono label and the drawing is the display line.
 *
 * ## Two states, not three
 *
 * Signed out, and a guest upgrading. The second is a different question — not
 * « why sign in » but « do I lose what I drew » — and it is the one the site
 * never answered, though the answer is yes-you-keep-it and there is a spec that
 * proves it. It gets its own heading, its own sentence, and its own face: the
 * one the guest already wears, held still, because they are not being offered a
 * face — they are keeping one.
 *
 * A `?redirect=` is deliberately *not* a third state. It says which page was
 * interrupted, not why somebody is here, and a heading per entry point is a
 * matrix of wording nobody reads.
 */
export function SignInForm({
  onSuccess,
  redirect,
  failed,
  banned,
  guest,
}: SignInFormProps) {
  const { t } = useTranslations();
  const signInGoogle = useSignInGoogle();
  const signInAnonymous = useSignInAnonymous();
  // The route lets a guest back onto this page so they can upgrade to a real
  // account — but signing in anonymously twice is a 400, so no guest button for
  // them. See `guest` above for why their profile is what says so.
  const isGuest = Boolean(guest);
  // Not this page but the one behind it, on its way through the round trip.
  // The address travels in `?redirect=`; this rides on the entry, and Google is
  // where an entry stops surviving — see `pending-back-to`.
  const from = useLocation({ select: (location) => location.state.from });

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
    landing:
      (banned && t('auth.signIn.banned')) ||
      (failed && t('auth.signIn.googleFailed')),
    google:
      signInGoogle.error &&
      (signInGoogle.error.message || t('auth.signIn.googleFailed')),
    guest:
      signInAnonymous.error &&
      (signInAnonymous.error.message || t('auth.signIn.guestFailed')),
  };
  const error = failure[attempted];

  return (
    // `flex-1` claims what the shell leaves under the header, and the content
    // centres in it: this page has one gesture on it, and a card hanging from
    // the top of an otherwise empty screen reads as the page having failed to
    // load the rest of itself.
    <main className="flex flex-1 items-center px-4 py-8 sm:px-8 sm:py-12">
      {/* Two columns sized to what is in them rather than to halves of the
          page, then centred as a pair: split down the middle, a 20rem drawing
          and a 24rem column of text sit at opposite edges of the screen with a
          hole between them, and read as two pages rather than one sentence.

          Below `lg` they stack into one measure the width of the text column,
          rather than into the full width of whatever screen this is. The band
          between a phone and a laptop is where a stacked layout goes wrong: at
          800px the buttons would run the whole way across while the drawing sat
          in the left third of the line, and the two would stop looking like one
          thing. One column, centred, contents still left-aligned. */}
      <div className="mx-auto grid w-full max-w-sm items-center gap-6 sm:gap-8 lg:w-auto lg:max-w-none lg:grid-cols-[20rem_24rem] lg:gap-16">
        {/* Full width of that column, so the drawing is the biggest thing on a
            phone rather than a stamp with the buttons running past it — the
            size the feed gives a sprite at its last step, where one stands per
            row. Left-aligned like everything else on this site: centred, it
            would sit on one axis while the heading under it sat on another. */}
        <div className="w-full">
          {/* A frame rather than a bare drawing, and the heavy rule the header
              wears rather than the hairline a card would: what is inside it
              changes, and a window is the thing a reader stops reading as a
              picture that jumped. */}
          <div className="border border-foreground bg-surface p-4 sm:p-8">
            {guest ? (
              <AvatarView
                pixels={guest.avatar.pixels}
                seed={guest.avatar.seed}
                // Decorative here too: the address under it names this account
                // better than « a drawing » would, and it is already text.
                label=""
                className="w-full"
              />
            ) : (
              <FaceReel />
            )}
          </div>

          {/* Only under a guest's own face, where it says whose it is — the
              label device the feed puts under every tile. The reel above wants
              no caption: a picture of nobody in particular explains itself
              beside a heading that says « sign in », and a line naming it would
              be the page telling a reader what they are looking at. */}
          {guest && (
            <p className="mt-3 font-mono text-label tracking-[0.16em] text-muted-foreground uppercase">
              @{guest.handle}
            </p>
          )}
        </div>

        <div className="w-full">
          <h1 className="font-display text-display tracking-[0.01em] uppercase">
            {isGuest ? t('auth.signIn.upgradeTitle') : t('auth.signIn.title')}
          </h1>
          {/* Only for a guest, who has a question. Signed out there is nothing
              to say that the screen does not already show: one button naming
              the provider, another naming the way in without one, and the line
              at the foot saying what opening an account commits to. A sentence
              between the heading and the button would be a page explaining
              itself over a gesture nobody needed help with. */}
          {isGuest && (
            <p className="mt-4 text-sm text-muted-foreground">
              {t('auth.signIn.upgradeDescription')}
            </p>
          )}

          {/* Still a form, and still a submit: the keyboard reached this button
              through the fields that used to be here, and it has to keep
              reaching it now that they are gone. */}
          <form
            className="mt-8 flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              setAttempted('google');
              signInGoogle.mutate({ redirect, from });
            }}
          >
            {/* Mounted with its message rather than a box that stays put and
                changes contents — `role="alert"` only announces what arrives
                after it. See `ErrorText`. */}
            {error && <ErrorText boxed>{error}</ErrorText>}

            <Button type="submit" size="lg" disabled={pending}>
              {pending ? t('common.pending') : t('auth.signIn.google')}
            </Button>
          </form>

          {/* Directly under the other one, a button's gap away: these are two
              doors and they read as a pair. The terms used to sit between them
              — four lines of small grey type, which made the second door an
              afterthought of the first — and a rule put in to undo that damage
              would only be a quieter version of the same wedge. Nothing
              separates them now because nothing should.

              Outside the form all the same: it is not a second submit. A guest
              has already walked through it, and signing in anonymously twice is
              a 400. */}
          {!isGuest && (
            <div className="mt-4">
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="w-full"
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
              <p className="mt-4 text-xs text-muted-foreground">
                {t('auth.signIn.guestNote')}
              </p>
            </div>
          )}

          {/* Under both doors, because the half of it that matters most is true
              of both: a sprite is released into the public domain by the
              gesture that publishes it, and a guest publishes. It used to sit
              inside the form, directly under the Google button, on the argument
              that the terms bind an account — which is true of the terms and
              not of the licence, so the sentence was qualifying one door while
              stating a fact about the whole site.

              Stated rather than ticked: a checkbox would be a box every visitor
              has to tick before either button on the screen works. What it has
              to be is legible at the moment somebody commits, and this is the
              last thing under both of them.

              It does not replace `LicenseNotice`, which stands beside every
              publish button: this is the fine print of a page, that is the
              sentence attached to the gesture, one sprite at a time. */}
          <p className="mt-8 border-t border-border pt-8 text-xs text-muted-foreground">
            {t('auth.signIn.terms')}{' '}
            <Link
              to="/terms"
              className="text-foreground underline underline-offset-2"
            >
              {t('auth.signIn.termsLink')}
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
