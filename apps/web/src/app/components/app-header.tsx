import { useCallback, useEffect, useState } from 'react';
import { Link, useMatchRoute, useNavigate } from '@tanstack/react-router';
import {
  Button,
  ChevronDownIcon,
  Menu,
  MenuContent,
  MenuIndicator,
  MenuItem,
  MenuPortal,
  MenuPositioner,
  MenuTrigger,
  PencilIcon,
  menuContentVariants,
  menuItemVariants,
  PIXEL_COLOR_NAMES,
  PIXEL_PALETTE,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { USER_ROLE_MODERATOR } from '@repo/contract/moderation';

import { CHROME_BAR_CLASS } from '#/app/chrome';
import { FestiveFall } from '#/app/components/festive-fall';
import { FestiveScreensaver } from '#/app/components/festive-screensaver';
import { drawFestiveFall } from '#/app/festive-fall';
import type { FestivePixel } from '#/app/festive-fall';
import { useSession } from '#/features/auth/api/session';
import { useSignOut } from '#/features/auth/api/sign-out';
import { NotificationBell } from '#/features/notification/components/notification-bell';
import { useNotificationStream } from '#/features/notification/api/use-notification-stream';
import { useMyProfileQuery } from '#/features/profile/api/get-profile';
import { setFavicon } from '#/utils/favicon';

/*
 * The mark beside the wordmark is a pixel, drawn in one of the colours a sprite
 * is drawn with — the palette is what the app is about, so the header picks
 * from it rather than from the accent.
 *
 * The three neutrals are out: the page is a cool concrete and its ink is nearly
 * black, so black, white and grey read as part of the chrome rather than as a
 * colour. Excluded by name rather than by index, so reordering the palette in
 * @repo/ui cannot silently let one back in.
 */
const NEUTRALS: ReadonlySet<string> = new Set(['Black', 'White', 'Grey']);
const MARK_COLORS = PIXEL_PALETTE.filter(
  (_, index) => !NEUTRALS.has(PIXEL_COLOR_NAMES[index] ?? ''),
);

/** Any mark colour but the one showing, so a click always visibly lands. */
function pickMarkColor(current?: string): string {
  const choices = MARK_COLORS.filter((color) => color !== current);
  // The `??` is for the type-checker alone: `choices` is never empty, since
  // `current` removes at most one of the seven.
  return (
    choices[Math.floor(Math.random() * choices.length)] ?? PIXEL_PALETTE[4]
  );
}

export function AppHeader() {
  // Drawn in the initialiser rather than on every render: a colour that changed
  // under a menu opening would read as a glitch. It holds until the tab is
  // reloaded, or until someone clicks it.
  const [markColor, setMarkColor] = useState(() => pickMarkColor());
  // Counts clicks rather than holding a boolean: it is what re-keys the letters
  // below, and remounting them is the only way to replay a CSS animation on an
  // element that never left the page. A flag would run once and then sit true.
  const [hops, setHops] = useState(0);
  // The tab wears the same colour as the mark, and follows it when it changes:
  // one draw per tab, and the icon in the strip is the one on the page. An
  // effect rather than a call beside `setMarkColor`, so the two cannot drift —
  // the header is mounted by the root route, on every page.
  useEffect(() => setFavicon(markColor), [markColor]);
  const navigate = useNavigate();
  // Whether the reader is standing at the door, which two controls below read:
  // the one that invites them to draw, and the one that invites them to sign in.
  // Both are answered by the page they are already on.
  //
  // `useMatchRoute` rather than a comparison against a pathname string: it is
  // typed against the route tree, so renaming the route breaks the build
  // instead of quietly putting the controls back.
  const matchRoute = useMatchRoute();
  const atTheDoor = Boolean(matchRoute({ to: '/sign-in' }));
  // The studio is the one place the holiday fall stays out of: loose pixels
  // drifting over a drawing made of pixels are indistinguishable from it.
  const inTheStudio =
    Boolean(matchRoute({ to: '/sprites/new' })) ||
    Boolean(matchRoute({ to: '/sprites/$spriteId/edit' }));
  // Null out of season, and between two clicks on the mark.
  const [fall, setFall] = useState<FestivePixel[] | null>(null);
  const endFall = useCallback(() => setFall(null), []);
  const { t } = useTranslations();
  const session = useSession();
  const signOut = useSignOut({ onSuccess: () => navigate({ to: '/' }) });
  // The handle is not in the session — see the note on `user_profile` in
  // `@repo/db` — so the one address the menu points at is a query of its own.
  // It answers null signed out, which is what makes it safe to call here rather
  // than inside the branch below.
  const myProfile = useMyProfileQuery();

  const account = session.data?.user;
  const isGuest = Boolean(account?.isAnonymous);
  // Only decides whether the stats item is drawn; the page and the query each
  // check the role again, the query against the row rather than this cache.
  const isModerator = account?.role === USER_ROLE_MODERATOR;
  /**
   * What the menu is named after: the reader, not their address.
   *
   * It used to be the email, with a carve-out for guests — who have none of
   * their own, Better Auth mints them a `temp@<uuid>.com`. There is no reason
   * left for the carve-out and there never was much of one for the email: an
   * address is how the site reaches somebody, a name is who they are, and this
   * menu is theirs.
   *
   * Read off the profile rather than off `session.user.name`, and that is not
   * interchangeable. The session cookie is cached for five minutes, so a name
   * taken from it would keep answering with the old one for that long after a
   * rename — under a header sitting next to a profile page already showing the
   * new one. `updateProfile` in `@repo/api` states the rule this follows: every
   * user-visible read of a name comes from a join, never from the session.
   *
   * The session is the fallback all the same, for the moment before the query
   * lands and for the account with no profile row that `getMyProfile` answers
   * null for. It is the same name, only staler.
   */
  const accountName = account
    ? (myProfile.data?.name ?? account.name)
    : undefined;

  // Mounted here and nowhere else. The header is rendered by the root route, so
  // one call covers every page — and every *extra* call would be one more
  // EventSource against a browser that allows six connections per origin. The
  // id rather than « is there a session »: a guest becoming an account is a
  // change of reader the stream cannot see any other way — see the hook.
  useNotificationStream(account?.id);

  return (
    <>
      {/* Pinned: the feed is unbounded, and a header that scrolls away with the
        first row of the grid takes the way out with it. It steps aside while the
        page goes down all the same — see `useAutoHideChrome` — without giving up
        the height it occupies; how, and why it is not this file's to decide, is
        in `CHROME_BAR_CLASS`.

        Ruled in the same grey as the rules under it — the feed's sidebar, the
        profile's tabs. An ink line here was the one black edge in a frame of grey
        ones, and drew the eye to the furniture rather than to the drawings. */}
      <header
        data-app-chrome
        className={`sticky top-0 z-30 h-[var(--app-header)] border-b border-border bg-background ${CHROME_BAR_CLASS}`}
      >
        {/* Full width rather than centred on a measure: the page under it is
          edge-to-edge, and the two bars have to start on the same line. */}
        <div className="grid h-full w-full grid-cols-12 px-4 sm:px-8">
          {/* The mark is a button, so it sits beside the wordmark rather than
            inside it: nested in the link, a click on it would navigate home. */}
          <div className="col-span-5 flex h-full items-center gap-2 sm:col-span-4">
            <button
              type="button"
              aria-label={t('header.markColor')}
              onClick={() => {
                setMarkColor(pickMarkColor);
                setHops((count) => count + 1);
                // One at a time: a click during a fall lets it finish, rather
                // than wiping it off the page to start over.
                if (!inTheStudio) {
                  setFall((current) => current ?? drawFestiveFall());
                }
              }}
              // The colour eases in rather than cutting: the palette is the point
              // of the button, and a swap read as a flicker at this size. Under
              // `motion-safe` because the transition is the whole of the effect —
              // a reader who asked for less motion still gets the new colour, at
              // once.
              className="size-4 shrink-0 cursor-pointer outline-none motion-safe:transition-colors motion-safe:duration-300 motion-safe:ease-out focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:size-5"
              style={{ backgroundColor: markColor }}
            />
            <Link
              to="/"
              search={{}}
              // Named here, because the letters below are split one span apiece
              // and hidden: read as characters, the word is spelled out.
              aria-label={t('app.name')}
              // `font-display` has one weight and is set in capitals — see the
              // note on the token. Its own tracking is tight enough.
              className="flex h-full items-center font-display text-xl tracking-[0.02em] uppercase sm:text-2xl"
            >
              <span aria-hidden="true">
                {[...t('app.name')].map((letter, index) => (
                  // The key carries the click count, so every click remounts the
                  // letters and the animation runs again. Untouched, `hops` is 0
                  // and the class is absent — the wordmark does not hop itself
                  // into view on load.
                  <span
                    key={`${hops}-${index}`}
                    className={hops > 0 ? 'wordmark-hop' : 'inline-block'}
                    // The stagger, and the only part of the hop that varies per
                    // letter — see the keyframes in `styles.css`.
                    style={{ animationDelay: `${index * 45}ms` }}
                  >
                    {letter}
                  </span>
                ))}
              </span>
            </Link>
          </div>

          <nav className="col-span-7 flex h-full items-center justify-end gap-x-3 sm:col-span-8 sm:gap-x-6">
            {/* The one thing the app invites to, and so the one thing that belongs
              beside the wordmark rather than among the feed's own filters, where
              it used to sit. It is here on every page for the same reason it was
              shown to everyone on the home: drawing is not a thing one comes back
              to a particular screen to do.

              Shown signed in or not, and it now leads to the same place either
              way: the studio is open to anybody, and the session is opened by
              the save rather than by the click that gets there. It used to
              land a signed-out reader on the sign-in page, which is a screen
              between deciding to draw and drawing.

              Every page but that sign-in page itself. The reason is no longer
              the guard — nothing sends a reader there against their will — but
              what the page is: one choice, between opening an account and not,
              and a second invitation printed over it is the header talking
              across a question it just asked.

              The word steps aside on a narrow screen and the mark stands for it,
              named all the same: the account beside it is a name of unknown
              length, and two things competing for one line is what the header
              spends its width on first. */}
            {!atTheDoor && (
              <Button size="sm" asChild className="shrink-0">
                <Link to="/sprites/new" aria-label={t('header.newSprite')}>
                  <PencilIcon className="size-4 shrink-0" />
                  <span className="hidden sm:inline">
                    {t('header.newSprite')}
                  </span>
                </Link>
              </Button>
            )}

            {/* Only for someone there is something to notify. The shell decides,
              because the shell is the one layer allowed to read the session —
              the feature below is handed the fact rather than looking it up,
              the same way `LikeButton` is handed its `ensureSession`. */}
            {account ? <NotificationBell /> : null}

            {session.isPending ? null : account ? (
              <>
                <Menu
                  aria-label={accountName}
                  positioning={{ placement: 'bottom-end', gutter: 8 }}
                >
                  {/* Shown at every width: this menu is the only way to « my
                    sprites », so a narrow screen cannot be the one that hides
                    it. The name it carries is of unknown length, which is what
                    `max-w-32` and the truncation below are for. */}
                  <MenuTrigger className="flex max-w-32 cursor-pointer items-center gap-2 text-label font-medium tracking-[0.02em] text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface sm:max-w-48">
                    <span className="truncate">{accountName}</span>
                    <MenuIndicator asChild>
                      <ChevronDownIcon className="size-3 shrink-0 transition-transform data-[state=open]:rotate-180" />
                    </MenuIndicator>
                  </MenuTrigger>
                  <MenuPortal>
                    <MenuPositioner>
                      <MenuContent className={menuContentVariants()}>
                        {/* First, and only for a guest: signing in for real from
                          their session is what keeps their sprites — Better
                          Auth hands them to the new account and retires the
                          anonymous one. Signing out instead loses them, and
                          that item sits right below.

                          It points at /sign-in like everyone else's, because
                          there is one door now: the page reads the session and
                          hides the guest button from a guest, so what is left
                          on it is the one button this item exists for. */}
                        {isGuest && (
                          <MenuItem value="sign-up" asChild>
                            <Link to="/sign-in" className={menuItemVariants()}>
                              {t('header.signUp')}
                            </Link>
                          </MenuItem>
                        )}
                        {/* A link rather than a `onSelect` navigation: the way to
                          one's own profile is an address, and this keeps it one
                          — hoverable, openable in a tab, preloaded like the
                          rest.

                          Absent until the handle is known rather than pointed
                          somewhere provisional: the address *is* the handle,
                          and the query behind it resolves in the same round as
                          the session this menu already waited for. */}
                        {myProfile.data && (
                          <MenuItem value="my-profile" asChild>
                            <Link
                              to="/u/$handle"
                              params={{ handle: myProfile.data.handle }}
                              search={{}}
                              className={menuItemVariants()}
                            >
                              {t('header.myProfile')}
                            </Link>
                          </MenuItem>
                        )}
                        {isModerator && (
                          <MenuItem value="stats" asChild>
                            <Link to="/stats" className={menuItemVariants()}>
                              {t('header.stats')}
                            </Link>
                          </MenuItem>
                        )}
                        {/* The one standing way to the terms. The two consent
                          notices link to them at the moment they decide
                          something, which leaves nobody a way back afterwards —
                          and the page now also says where the code is. A
                          signed-out reader has no menu, and does not need this
                          one: the sign-in page a click away carries the link. */}
                        <MenuItem value="terms" asChild>
                          <Link to="/terms" className={menuItemVariants()}>
                            {t('header.terms')}
                          </Link>
                        </MenuItem>
                        <MenuItem
                          value="sign-out"
                          disabled={signOut.isPending}
                          onSelect={() => signOut.mutate()}
                          // The only item that can be busy: signing out is a
                          // mutation, the other two are addresses. The disabled
                          // styling is in the variant's base, so nothing is
                          // appended for it here.
                          className={menuItemVariants()}
                        >
                          {t('header.signOut')}
                        </MenuItem>
                      </MenuContent>
                    </MenuPositioner>
                  </MenuPortal>
                </Menu>
              </>
            ) : (
              // The way in, on every page but the way in itself — where it is a
              // link to the page under it, and the last thing left in the header
              // once the draw button has stepped aside. What is left there is the
              // wordmark, which is the right amount of chrome over a screen whose
              // whole content is the choice.
              !atTheDoor && (
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/sign-in">{t('header.signIn')}</Link>
                </Button>
              )
            )}
          </nav>
        </div>
      </header>
      {/* Beside the header rather than in it: a hidden bar is a translated one,
        and a transform makes `fixed` measure against the bar. */}
      {fall && !inTheStudio && <FestiveFall pixels={fall} onDone={endFall} />}
      {!inTheStudio && <FestiveScreensaver />}
    </>
  );
}
