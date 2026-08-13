import { Link, useNavigate } from '@tanstack/react-router';
import {
  Button,
  Menu,
  MenuContent,
  MenuIndicator,
  MenuItem,
  MenuPortal,
  MenuPositioner,
  MenuTrigger,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useSession } from '#/features/auth/api/session';
import { useSignOut } from '#/features/auth/api/sign-out';

export function AppHeader() {
  const navigate = useNavigate();
  const { t } = useTranslations();
  const session = useSession();
  const signOut = useSignOut({ onSuccess: () => navigate({ to: '/' }) });

  return (
    // Pinned: the gallery scrolls a full screen at a time, and a header that
    // scrolls away with the first sprite takes the way out with it.
    <header className="sticky top-0 z-30 h-[var(--app-header)] border-b border-foreground bg-background">
      {/* Full width rather than centred on a measure: the page under it is
          edge-to-edge, and the two bars have to start on the same line. */}
      <div className="grid h-full w-full grid-cols-12 px-4 sm:px-8">
        <Link
          to="/"
          search={{}}
          // `font-display` has one weight and is set in capitals — see the note
          // on the token. Its own tracking is tight enough.
          className="col-span-5 flex h-full items-center gap-2 font-display text-xl tracking-[0.02em] uppercase sm:col-span-4 sm:text-2xl"
        >
          <span aria-hidden className="h-5 w-1.5 shrink-0 bg-accent" />
          {t('app.name')}
        </Link>

        <nav className="col-span-7 flex h-full items-center justify-end gap-x-3 sm:col-span-8 sm:gap-x-6">
          {session.isPending ? null : session.data ? (
            <>
              <Menu
                aria-label={session.data.user.email}
                positioning={{ placement: 'bottom-end', gutter: 8 }}
              >
                {/* Shown at every width, unlike the email it is named after:
                    this menu is the only way to « mes sprites », so a narrow
                    screen cannot be the one that hides it. */}
                <MenuTrigger className="flex max-w-32 cursor-pointer items-center gap-2 text-label font-medium tracking-[0.02em] text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface sm:max-w-48">
                  <span className="truncate">{session.data.user.email}</span>
                  <MenuIndicator asChild>
                    <svg
                      aria-hidden
                      className="size-3 shrink-0 transition-transform data-[state=open]:rotate-180"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    >
                      <path d="m4 6 4 4 4-4" />
                    </svg>
                  </MenuIndicator>
                </MenuTrigger>
                <MenuPortal>
                  <MenuPositioner>
                    <MenuContent className="menu-content z-50 min-w-48 border border-foreground bg-surface p-1 outline-none">
                      {/* A link rather than a `onSelect` navigation: the way to
                          one's own sprites is an address, and this keeps it one
                          — hoverable, openable in a tab, preloaded like the rest. */}
                      <MenuItem value="my-sprites" asChild>
                        <Link
                          to="/my-sprites"
                          className="flex cursor-pointer items-center px-3 py-2 text-label font-medium tracking-[0.02em] outline-none data-highlighted:bg-foreground data-highlighted:text-primary-foreground"
                        >
                          {t('header.mySprites')}
                        </Link>
                      </MenuItem>
                      <MenuItem
                        value="sign-out"
                        disabled={signOut.isPending}
                        onSelect={() => signOut.mutate()}
                        className="flex cursor-pointer items-center px-3 py-2 text-label font-medium tracking-[0.02em] outline-none data-highlighted:bg-foreground data-highlighted:text-primary-foreground data-disabled:pointer-events-none data-disabled:opacity-50"
                      >
                        {t('header.signOut')}
                      </MenuItem>
                    </MenuContent>
                  </MenuPositioner>
                </MenuPortal>
              </Menu>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/sign-in">{t('header.signIn')}</Link>
              </Button>
              <Button size="sm" asChild>
                <Link to="/sign-up">{t('header.signUp')}</Link>
              </Button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
