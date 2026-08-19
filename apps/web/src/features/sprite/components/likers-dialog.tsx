import { useState } from 'react';
import { ErrorText, Tooltip } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useSpriteLikersQuery } from '#/features/sprite/api/get-sprite-likers';
import { formatSpriteDate } from '#/features/sprite/format';
import {
  SpriteDialog,
  SpriteDialogMore,
} from '#/features/sprite/components/sprite-dialog';
import { apiErrorMessage } from '#/utils/api-error';

type LikersDialogProps = {
  spriteId: string;
  /** The number on the trigger — the sprite's own, optimistic like and all. */
  likeCount: number;
};

/**
 * The number beside the heart, and the list behind it.
 *
 * The count is a control rather than a caption: the heart says what the reader
 * can do, this says what everyone else did — and lets them see who. Public,
 * like the page it opens from.
 *
 * A bare number, as everywhere else a count sits under a drawing: « 39 likes »
 * spelled out was a sentence where the heart to its left had already said the
 * verb. The phrase survives as the control's name, which is what a screen
 * reader announces and what titles the dialog it opens.
 */
export function LikersDialog({ spriteId, likeCount }: LikersDialogProps) {
  const { t } = useTranslations();
  const [open, setOpen] = useState(false);
  const likers = useSpriteLikersQuery(spriteId, open);
  const items = likers.data?.pages.flatMap((page) => page.items) ?? [];
  const label =
    likeCount === 1
      ? t('sprite.like.countOne', { count: likeCount })
      : t('sprite.like.count', { count: likeCount });

  return (
    <SpriteDialog
      open={open}
      onOpenChange={setOpen}
      title={label}
      trigger={
        <Tooltip label={t('sprite.like.see')}>
          <button
            type="button"
            aria-label={label}
            className="cursor-pointer px-1 py-2 font-mono text-sm tabular-nums text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {likeCount}
          </button>
        </Tooltip>
      }
    >
      {likers.isPending ? (
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      ) : /* Only when nothing is on screen does the error get to be the whole
             answer, as in `SpriteGrid`: an infinite query keeps the pages it
             holds when a *next* one fails, and replacing the readers already
             listed with one line of error would take the answer away to report
             a failure the foot below is already reporting. */
      items.length === 0 ? (
        likers.isError ? (
          <ErrorText>
            {t('sprite.detail.listError', {
              message: apiErrorMessage(t, likers.error),
            })}
          </ErrorText>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t('sprite.like.empty')}
          </p>
        )
      ) : (
        <ul className="flex flex-col">
          {items.map((liker) => (
            <li key={liker.id} className="flex items-center gap-3 py-2">
              {/* A square of the reader's initial rather than a portrait: the
                  app holds no picture of anyone, and an empty circle would be a
                  promise of one. Square like everything else here. */}
              <span
                aria-hidden
                className="grid size-8 shrink-0 place-items-center bg-muted font-mono text-label uppercase"
              >
                {liker.name.slice(0, 1)}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm">
                {liker.name}
              </span>
              <span className="shrink-0 font-mono text-label tracking-[0.12em] text-muted-foreground uppercase">
                {formatSpriteDate(liker.likedAt)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <SpriteDialogMore
        hasMore={Boolean(likers.hasNextPage)}
        pending={likers.isFetchingNextPage}
        onMore={() => void likers.fetchNextPage()}
        error={
          // Only a failure of the *next* page: the first one's is the body's
          // above, and showing both would say it twice.
          likers.data && likers.error ? apiErrorMessage(t, likers.error) : null
        }
      />
    </SpriteDialog>
  );
}
