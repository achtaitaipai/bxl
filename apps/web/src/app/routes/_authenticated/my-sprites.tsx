import { Link, createFileRoute } from '@tanstack/react-router';
import { Button } from '@repo/ui';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';

import {
  mySpritesQueryOptions,
  useMySpritesQuery,
} from '#/features/sprite/api/get-sprites';
import { SpriteList } from '#/features/sprite/components/sprite-list';
import { MySpriteActions } from '#/features/sprite/components/my-sprite-actions';
import { pageTitle } from '#/utils/document-title';

export const Route = createFileRoute('/_authenticated/my-sprites')({
  loader: ({ context: { queryClient } }) => {
    void queryClient.prefetchInfiniteQuery(mySpritesQueryOptions());
  },
  head: () => ({ meta: pageTitle(t('mySprites.title')) }),
  component: MySprites,
});

function MySprites() {
  const { t } = useTranslations();
  const query = useMySpritesQuery();

  const sprites = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{t('mySprites.title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('mySprites.subtitle')}
          </p>
        </div>
        <Button size="sm" asChild>
          <Link to="/sprites/new">{t('header.newSprite')}</Link>
        </Button>
      </div>

      <div className="mt-8">
        <SpriteList
          sprites={sprites}
          // Nothing to read: `_authenticated` already turned away everyone else.
          isSignedIn
          isPending={query.isPending}
          error={query.error}
          emptyMessage={t('mySprites.empty')}
          hasNextPage={query.hasNextPage}
          isFetchingNextPage={query.isFetchingNextPage}
          fetchNextPage={query.fetchNextPage}
          // The row owns its mutations — see `MySpriteActions`.
          renderActions={(sprite) => (
            <MySpriteActions spriteId={sprite.id} status={sprite.status} />
          )}
        />
      </div>
    </main>
  );
}
