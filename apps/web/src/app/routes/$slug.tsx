import { Link, createFileRoute, notFound } from '@tanstack/react-router';
import { Badge, Button, SpriteView } from '@repo/ui';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';

import { useSession } from '#/features/auth/api/session';
import {
  spriteBySlugQueryOptions,
  useSpriteBySlugQuery,
} from '#/features/sprite/api/get-sprite-by-slug';
import { LikeButton } from '#/features/sprite/components/like-button';
import { CATEGORY_KEYS } from '#/features/sprite/constants';
import { formatSpriteDate } from '#/features/sprite/format';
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
export const Route = createFileRoute('/$slug')({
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
  const { t } = useTranslations();
  // The shell reads the session; `features/sprite` is not allowed to.
  const { data: session } = useSession();
  const sprite = useSpriteBySlugQuery(slug);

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

  if (!sprite.data) {
    return (
      <main className="mx-auto w-full max-w-2xl px-4 py-10">
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      </main>
    );
  }

  const { title, pixels, category, author, createdAt } = sprite.data;

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      {/* The whole point of the page: the drawing at a size the feed's
          thumbnail cannot give it. Checkerboarded, because at this scale the
          transparent pixels are part of what there is to look at. */}
      <SpriteView
        value={pixels}
        label={title}
        checkerboard
        className="mx-auto max-w-sm border border-border"
      />

      <div className="mt-8 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl leading-tight font-bold">{title}</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('sprite.card.byline', {
              author: author.name,
              date: formatSpriteDate(createdAt),
            })}
          </p>
        </div>
        <Badge className="shrink-0">{t(CATEGORY_KEYS[category])}</Badge>
      </div>

      <div className="mt-6 flex items-center gap-3">
        <LikeButton
          spriteId={sprite.data.id}
          likeCount={sprite.data.likeCount}
          likedByMe={sprite.data.likedByMe}
          isSignedIn={Boolean(session)}
        />
        <Button variant="ghost" asChild className="ml-auto">
          <Link to="/" search={{}}>
            {t('common.backHome')}
          </Link>
        </Button>
      </div>
    </main>
  );
}
