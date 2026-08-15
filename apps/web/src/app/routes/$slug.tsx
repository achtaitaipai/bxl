import { useEffect, useRef } from 'react';
import {
  Link,
  createFileRoute,
  notFound,
  useLocation,
} from '@tanstack/react-router';
import { Button } from '@repo/ui';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';
import { spriteId } from '@repo/contract/sprite';
import { z } from 'zod';

import { useSession } from '#/features/auth/api/session';
import {
  spriteBySlugQueryOptions,
  useSpriteBySlugQuery,
} from '#/features/sprite/api/get-sprite-by-slug';
import { useToggleSpriteLike } from '#/features/sprite/api/like-sprite';
import { SpriteSpecimen } from '#/features/sprite/components/sprite-specimen';
import { SpriteOwnerActions } from '#/features/sprite/components/sprite-owner-actions';
import { useGoToMyProfile } from '#/features/profile/api/go-to-my-profile';
import { SetAvatarButton } from '#/features/profile/components/set-avatar-button';
import { MessageScreen } from '#/app/components/message-screen';
import { BACK_TO_HOME } from '#/hooks/use-back-to';
import { apiErrorCode, apiErrorMessage } from '#/utils/api-error';
import { pageTitle } from '#/utils/document-title';

/**
 * One sprite, at the address the feed advertises.
 *
 * The last route of the tree: a single dynamic segment at the root matches any
 * one-segment URL, and TanStack ranks static segments above it, so `/sign-in`
 * and `/u/charles` are still themselves. Everything else that used to be a
 * 404 now arrives here — which is why an unclaimed address has to become one
 * again, in the loader.
 */
// One thing travels with the slug, and it is not about the sprite: what the
// reader was in the middle of doing when they got here.
//
// A like clicked while signed out, taken through `/sign-in?redirect=` and
// pushed on return — see the effect in `SpritePage`. It is in the address
// because that is what survives the round trip: the sign-in is a page of its
// own, and coming back from it is a new history entry with nothing on it.
// Parsed rather than read raw, and as an id, so a forged value falls away here
// rather than reaching the server; `.catch` drops it instead of throwing, since
// a bad marker must not cost the reader the page.
//
// Where the reader came from is the other half of that sentence, and it is not
// here: it rides on the history entry instead — see `useBackTo`.
const searchInput = z.object({
  like: spriteId.optional().catch(undefined),
});

export const Route = createFileRoute('/$slug')({
  validateSearch: searchInput,
  loader: async ({ context: { queryClient }, params: { slug } }) => {
    try {
      // Awaited rather than prefetched: the title below is the tab's, and the
      // head is written before the component renders.
      const sprite = await queryClient.ensureQueryData(
        spriteBySlugQueryOptions(slug),
      );

      return { title: sprite.title };
    } catch (error) {
      // Only when the server says so. Every other failure is transient, and
      // reporting a network outage as an address that does not exist tells the
      // visitor to give up on one that does — so it is left to the error
      // boundary, which offers a retry.
      if (apiErrorCode(error) === 'NOT_FOUND') throw notFound();

      throw error;
    }
  },
  head: ({ loaderData }) => ({
    // Absent while the loader is still running, and on the throw above — which
    // renders the not-found screen rather than this component.
    meta: pageTitle(loaderData?.title ?? t('app.name')),
  }),
  component: SpritePage,
});

function SpritePage() {
  const { slug } = Route.useParams();
  const { like } = Route.useSearch();
  // Written by whichever list the reader followed the sprite from, onto the
  // history entry that click created. Absent when they arrived by the address
  // itself.
  const from = useLocation({ select: (location) => location.state.from });
  const { t } = useTranslations();
  const navigate = Route.useNavigate();
  // The shell reads the session; `features/sprite` is not allowed to.
  const { data: session } = useSession();
  // Where a deletion leaves the author: the page they were reading is the page
  // that has just stopped existing.
  const goToMyProfile = useGoToMyProfile();
  const sprite = useSpriteBySlugQuery(slug);
  const toggle = useToggleSpriteLike();

  // The like the visitor clicked before signing in, pushed now that they can.
  // Here rather than on the home, which is where it used to live: the grid shows
  // a drawing and its title, so this page is now the only one that offers the
  // control — and a page's own search params are the page's to consume.
  //
  // Gated on `session`: right after sign-in the cache still holds the signed-out
  // answer until its refetch lands, so the effect simply waits for it — and a
  // visitor who arrives with the marker but never signs in pushes nothing.
  const replayed = useRef(false);
  const shownId = sprite.data?.id;
  useEffect(() => {
    if (!like || !session || !shownId || replayed.current) return;
    // Once only: the mutation object changes identity every render, and the
    // effect must not push again on the re-render its own mutation causes.
    replayed.current = true;
    // The sprite on the page, and no other. The marker rides in the address, so
    // `/<n'importe quel slug>?like=<un autre id>` is a link anybody can hand
    // out — and a signed-in reader opening it would be voting on a drawing they
    // were never shown. Dropped rather than refused: there is nothing to tell
    // them, and the page they asked for is the page they get.
    if (like === shownId) toggle.mutate({ id: like, liked: true });
    // The marker is consumed — a reload, or the URL passed around, must not
    // re-like. `replace` keeps the back button on the page, not the marker.
    //
    // `state: true` carries the entry's own state over, which is the way back:
    // a replace writes a whole new entry, and without this the reader would be
    // liking their way out of the page they came from.
    void navigate({ search: {}, state: true, replace: true });
  }, [like, session, shownId, toggle, navigate]);

  // The loader resolved this entry before the route rendered, so both branches
  // below are for what happens afterwards: an invalidation whose refetch fails,
  // or one still in flight.
  if (sprite.isError) {
    return (
      <MessageScreen
        title={t('appError.title')}
        description={apiErrorMessage(t, sprite.error)}
        actions={
          <Button variant="outline" asChild>
            <Link to="/" search={{}}>
              {t('common.backHome')}
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    // The gutters are the route's rather than the specimen's, so the message
    // below sits exactly where the page it is waiting for will.
    //
    // And the height is the route's too: one screen, less the header pinned
    // above it. `dvh` rather than `vh`, because on a phone the two differ by
    // the browser's own bar — and a fiche that fits in `vh` is a fiche whose
    // controls sit under that bar. Nothing here scrolls, so what the reader
    // sees is the whole page.
    <main className="mx-auto flex h-[calc(100dvh-var(--app-header))] w-full max-w-6xl flex-col px-6 py-4 md:px-12 md:py-6">
      {sprite.data ? (
        <SpriteSpecimen
          sprite={sprite.data}
          isSignedIn={Boolean(session)}
          // Computed here rather than in the component, for the reason the line
          // above gives: the shell reads the session, `features/sprite` does
          // not. It is what puts « Modifier » on the page — and since « mes
          // sprites » was replaced by a public gallery, this fiche is the only
          // way an author reaches the editor for a sprite already published.
          isOwner={session?.user.id === sprite.data.author.id}
          // Everything an author may do to their own drawing that is not
          // « Modifier ». Assembled here rather than in the component for the
          // reason the line above gives, and for one more: `SetAvatarButton`
          // writes to a profile, `features/sprite` may not read
          // `features/profile`, and the route may read both — which is also
          // where the way out after a deletion comes from.
          ownerActions={
            <>
              <SetAvatarButton
                spriteId={sprite.data.id}
                status={sprite.data.status}
              />
              <SpriteOwnerActions
                spriteId={sprite.data.id}
                title={sprite.data.title}
                category={sprite.data.category}
                status={sprite.data.status}
                onDeleted={goToMyProfile}
              />
            </>
          }
          backTo={from ?? BACK_TO_HOME}
        />
      ) : (
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      )}
    </main>
  );
}
