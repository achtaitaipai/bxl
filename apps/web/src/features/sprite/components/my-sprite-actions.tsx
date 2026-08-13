import { Link } from '@tanstack/react-router';
import { Button } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { SPRITE_DRAFT, type SpriteStatus } from '@repo/contract/sprite';

import { useDeleteSprite } from '#/features/sprite/api/delete-sprite';
import { usePublishSprite } from '#/features/sprite/api/publish-sprite';
import { DeleteSpriteButton } from '#/features/sprite/components/delete-sprite-button';
import { apiErrorMessage } from '#/utils/api-error';

type MySpriteActionsProps = {
  spriteId: string;
  status: SpriteStatus;
};

/**
 * The owner's controls for one row, its mutations included.
 *
 * One hook per row rather than one shared by the list: a mutation holds a
 * single `isPending` / `error` / `variables`, so a second delete started while
 * the first is in flight takes the pending state off the first row and drops
 * its error. Scoping the hooks to the row is what keeps them independent —
 * the same reason `LikeButton` owns its own.
 */
export function MySpriteActions({ spriteId, status }: MySpriteActionsProps) {
  const { t } = useTranslations();
  const remove = useDeleteSprite();
  const publish = usePublishSprite();

  const isDraft = status === SPRITE_DRAFT;

  return (
    <>
      {remove.error && (
        <p role="alert" className="text-xs text-destructive">
          {t('mySprites.deleteError', {
            message: apiErrorMessage(t, remove.error),
          })}
        </p>
      )}

      {/* Publishing is the one gesture here that the server can refuse: the
          drawing may have been published by someone else while this one was set
          aside, and this line is where its author finds out. */}
      {publish.error && (
        <p role="alert" className="text-xs text-destructive">
          {t('mySprites.publishError', {
            message: apiErrorMessage(t, publish.error),
          })}
        </p>
      )}

      {/* Only ever on the way out: a published sprite has no control here,
          because there is nothing it could do. */}
      {isDraft && (
        <Button
          variant="outline"
          size="sm"
          disabled={publish.isPending}
          onClick={() => publish.mutate({ id: spriteId })}
        >
          {t('mySprites.publish')}
        </Button>
      )}

      <Button variant="outline" size="sm" asChild>
        <Link to="/sprites/$spriteId/edit" params={{ spriteId }}>
          {t('common.edit')}
        </Link>
      </Button>

      <DeleteSpriteButton
        onConfirm={() => remove.mutate({ id: spriteId })}
        pending={remove.isPending}
      />
    </>
  );
}
