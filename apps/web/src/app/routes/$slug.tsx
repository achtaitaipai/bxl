import { useEffect, useRef } from 'react';
import { Link, createFileRoute, notFound } from '@tanstack/react-router';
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
import { MessageScreen } from '#/app/components/message-screen';
import { apiErrorCode, apiErrorMessage } from '#/utils/api-error';
import { pageTitle } from '#/utils/document-title';

/**
 * One sprite, at the address the feed advertises.
 *
 * The last route of the tree: a single dynamic segment at the root matches any
 * one-segment URL, and TanStack ranks static segments above it, so `/sign-in`
 * and `/my-sprites` are still themselves. Everything else that used to be a
 * 404 now arrives here — which is why an unclaimed address has to become one
 * again, in the loader.
 */
// The one thing this address carries besides the slug: a like clicked while
// signed out, taken through `/sign-in?redirect=` and pushed on return — see the
// effect in `SpritePage`. Parsed rather than read raw, and as an id, so a forged
// value falls away here rather than reaching the server; `.catch` drops it
// instead of throwing, since a bad marker must not cost the reader the page.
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
  const { t } = useTranslations();
  const navigate = Route.useNavigate();
  // The shell reads the session; `features/sprite` is not allowed to.
  const { data: session } = useSession();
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
  useEffect(() => {
    if (!like || !session || replayed.current) return;
    // Once only: the mutation object changes identity every render, and the
    // effect must not push again on the re-render its own mutation causes.
    replayed.current = true;
    toggle.mutate({ id: like, liked: true });
    // The marker is consumed — a reload, or the URL passed around, must not
    // re-like. `replace` keeps the back button on the page, not the marker.
    void navigate({ search: {}, replace: true });
  }, [like, session, toggle, navigate]);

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
    <main className="mx-auto w-full max-w-6xl px-6 py-8 md:px-12 md:py-12">
      {sprite.data ? (
        <SpriteSpecimen sprite={sprite.data} isSignedIn={Boolean(session)} />
      ) : (
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      )}
    </main>
  );
}
