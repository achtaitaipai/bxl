import { ConfirmDialog } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useBanSprite, useUnbanSprite } from '#/features/sprite/api/ban-sprite';
import { apiErrorMessage } from '#/utils/api-error';

type BanSpriteDialogProps = {
  spriteId: string;
  /** Whether the drawing is out of the world, and this is the way back. */
  banned: boolean;
  /**
   * Controlled, and mandatory: the item that opens this is in the fiche's
   * « ⋯ », and Ark dismisses that menu on select — see `ReportDialog`.
   */
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * What a moderator may do to somebody else's drawing, asked over the drawing.
 *
 * In `features/sprite` rather than a `features/moderation` of its own, and the
 * lint config is what decides it: one feature never imports another, and the
 * mutation has to reach `useInvalidateSprites`. The same call the codebase made
 * about `SetAvatarButton` — a profile write that lives in `features/profile` and
 * is composed onto this page by the route.
 *
 * One dialog for both directions, because the exchange is the same shape either
 * way: a question, an act named on its own button, and somewhere for the server
 * to refuse. Banning still asks harder than unbanning does — « Really ban it »
 * against « Put it back » — but undoing now asks too, which it did not when it
 * was a button: an item of a menu has nowhere to say « working… » and nowhere
 * to report a failure, and this has both.
 */
export function BanSpriteDialog({
  spriteId,
  banned,
  open,
  onOpenChange,
}: BanSpriteDialogProps) {
  const { t } = useTranslations();
  const ban = useBanSprite();
  const unban = useUnbanSprite();

  const mutation = banned ? unban : ban;

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={banned ? t('moderation.unbanSprite') : t('moderation.banSprite')}
      confirmLabel={
        banned
          ? t('moderation.unbanSpriteConfirm')
          : t('moderation.banSpriteConfirm')
      }
      pendingLabel={t('moderation.pending')}
      // « Keep it » is the answer to « ban this », and only to that: on the way
      // back the question is not about keeping anything.
      cancelLabel={banned ? t('common.cancel') : t('moderation.cancel')}
      // Putting a drawing back is not a destructive act, and should not wear
      // the colour of one.
      variant={banned ? 'solid' : 'destructive'}
      pending={mutation.isPending}
      error={
        mutation.error
          ? t('moderation.error', {
              message: apiErrorMessage(t, mutation.error),
            })
          : undefined
      }
      // Closed by the answer rather than by the caller: the page under it has
      // just changed, and the question it was asking has been answered.
      onConfirm={() =>
        mutation.mutate(
          { id: spriteId },
          { onSuccess: () => onOpenChange(false) },
        )
      }
    />
  );
}
