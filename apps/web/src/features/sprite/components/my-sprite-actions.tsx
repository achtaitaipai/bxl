import { Link } from '@tanstack/react-router';
import { Button } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useDeleteSprite } from '#/features/sprite/api/delete-sprite';
import { DeleteSpriteButton } from '#/features/sprite/components/delete-sprite-button';
import { apiErrorMessage } from '#/utils/api-error';

type MySpriteActionsProps = {
  spriteId: string;
};

/**
 * The owner's controls for one row, its delete mutation included.
 *
 * One hook per row rather than one shared by the list: a mutation holds a
 * single `isPending` / `error` / `variables`, so a second delete started while
 * the first is in flight takes the pending state off the first row and drops
 * its error. Scoping the hook to the row is what keeps the two independent —
 * the same reason `LikeButton` owns its own.
 */
export function MySpriteActions({ spriteId }: MySpriteActionsProps) {
  const { t } = useTranslations();
  const remove = useDeleteSprite();

  return (
    <>
      {remove.error && (
        <p role="alert" className="text-xs text-destructive">
          {t('mySprites.deleteError', {
            message: apiErrorMessage(t, remove.error),
          })}
        </p>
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
