import { useEffect, useState } from 'react';
import { ErrorText, Tooltip } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useBackTo } from '#/hooks/use-back-to';
import { useSpriteForksQuery } from '#/features/sprite/api/get-sprite-forks';
import {
  SpriteDialog,
  SpriteDialogMore,
} from '#/features/sprite/components/sprite-dialog';
import { SpriteTile } from '#/features/sprite/components/sprite-tile';
import { apiErrorMessage } from '#/utils/api-error';

type ForksDialogProps = {
  spriteId: string;
  /** Published forks alone, which is what the list behind it serves. */
  forkCount: number;
};

/**
 * The number beside the fork, and the drawings behind it.
 *
 * Tiles rather than titles: what someone made out of this drawing is a drawing,
 * and a list of names would say the one thing a reader cannot picture. The same
 * cell the home's grid is built from, so a fork is shown the way it is shown
 * everywhere else — and following one opens its own fiche.
 *
 * Shown at nought too, unlike the sentence it replaces: « started from 0 times » was a
 * claim about something that had not happened, a `0` beside a fork is a counter
 * — and one that never appears from under the reader's cursor the moment
 * someone takes the drawing up.
 */
export function ForksDialog({ spriteId, forkCount }: ForksDialogProps) {
  const { t } = useTranslations();
  const [open, setOpen] = useState(false);
  // Following a fork leads to a fiche of its own, and « Back » there has to
  // come back here — to the drawing it was made from, which is how the reader
  // got there. One step back, not the whole chain: this fiche's own way back is
  // on its own history entry, where the reader left it.
  const from = useBackTo();

  // …and the dialog has to be gone when they arrive.
  //
  // Both fiches are the same route — `/$slug` with another slug — so the router
  // hands the new sprite to the component that is already mounted rather than
  // mounting a new one, and every piece of state under it survives the
  // navigation, this one included. Closing on the address rather than on the
  // click that caused it: whatever moved the reader — a tile, the keyboard, the
  // back button — the answer is the same, and a link must stay a link.
  //
  // On the path alone, which is the whole of what changes here: `from` is built
  // fresh on every render, and a dialog closed on every render is a dialog that
  // never opens.
  useEffect(() => setOpen(false), [from.to]);
  const forks = useSpriteForksQuery(spriteId, open);
  const items = forks.data?.pages.flatMap((page) => page.items) ?? [];
  const label =
    forkCount === 1
      ? t('sprite.fork.countOne', { count: forkCount })
      : t('sprite.fork.count', { count: forkCount });

  return (
    <SpriteDialog
      open={open}
      onOpenChange={setOpen}
      title={label}
      trigger={
        <Tooltip label={t('sprite.fork.see')}>
          <button
            type="button"
            aria-label={label}
            className="cursor-pointer px-1 py-2 font-mono text-sm tabular-nums text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {forkCount}
          </button>
        </Tooltip>
      }
    >
      {forks.isPending ? (
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      ) : /* Only when nothing is on screen — see the same branch in
             `LikersDialog`. */
      items.length === 0 ? (
        forks.isError ? (
          <ErrorText>
            {t('sprite.detail.listError', {
              message: apiErrorMessage(t, forks.error),
            })}
          </ErrorText>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t('sprite.fork.empty')}
          </p>
        )
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3">
          {items.map((fork) => (
            <li key={fork.id}>
              <SpriteTile sprite={fork} from={from} />
            </li>
          ))}
        </ul>
      )}

      <SpriteDialogMore
        hasMore={Boolean(forks.hasNextPage)}
        pending={forks.isFetchingNextPage}
        onMore={() => void forks.fetchNextPage()}
        error={
          forks.data && forks.error ? apiErrorMessage(t, forks.error) : null
        }
      />
    </SpriteDialog>
  );
}
