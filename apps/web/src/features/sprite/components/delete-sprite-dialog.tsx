import { ConfirmDialog } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useDeleteSprite } from '#/features/sprite/api/delete-sprite';
import { apiErrorMessage } from '#/utils/api-error';

type DeleteSpriteDialogProps = {
  spriteId: string;
  /**
   * Controlled, and mandatory: this is opened by an item of the fiche's « ⋯ »,
   * and a dialog mounted inside a menu is torn down by the very click meant to
   * open it — see `ReportDialog`, which takes the same prop for the same
   * reason.
   */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Where the caller sends the author once the drawing is gone. Theirs to
   * decide rather than this component's: deleting the sprite a page is about
   * leaves the reader standing on an address that has stopped resolving.
   */
  onDeleted: () => void | Promise<void>;
};

/**
 * The question deleting asks, on the drawing's own page.
 *
 * A dialog where this used to be a `ConfirmButton` arming itself in the row of
 * controls: the gesture moved into the menu, and an item cannot arm — selecting
 * it closes the menu it is in. What the modal buys back is the room to say what
 * the act costs, which a two-word button never had, and somewhere for the
 * server's refusal to land.
 *
 * The studio still deletes from a button, and still with two clicks: there the
 * control sits alone at the foot of a screen, and it can arm in place.
 */
export function DeleteSpriteDialog({
  spriteId,
  open,
  onOpenChange,
  onDeleted,
}: DeleteSpriteDialogProps) {
  const { t } = useTranslations();
  const remove = useDeleteSprite({ onSuccess: onDeleted });

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('sprite.detail.deleteTitle')}
      description={t('sprite.detail.deleteWarning')}
      confirmLabel={t('sprite.form.deleteConfirm')}
      pendingLabel={t('sprite.form.deletePending')}
      cancelLabel={t('common.cancel')}
      pending={remove.isPending}
      error={
        remove.error
          ? t('sprite.detail.deleteError', {
              message: apiErrorMessage(t, remove.error),
            })
          : undefined
      }
      onConfirm={() => remove.mutate({ id: spriteId })}
    />
  );
}
