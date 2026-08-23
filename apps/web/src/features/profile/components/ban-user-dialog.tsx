import { ConfirmDialog } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useBanUser, useUnbanUser } from '#/features/profile/api/ban-user';
import { apiErrorMessage } from '#/utils/api-error';

type BanUserDialogProps = {
  handle: string;
  /** Whether the door is shut, and this is what opens it again. */
  banned: boolean;
  /**
   * Controlled, and mandatory: the item that opens this is in the profile's
   * « ⋯ », and Ark dismisses that menu on select — see `ReportDialog`.
   */
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * Closing an account, and opening it again — asked on the account's own page.
 *
 * « Close » rather than « ban » on every label, because that is what happens:
 * every drawing goes out of the gallery, the page stops answering, and the door
 * shuts. `terms.moderation` already promised it in those words, which is the
 * sentence this control is the enforcement of.
 *
 * One dialog for both directions, for the reason `BanSpriteDialog` gives about
 * the same pair.
 */
export function BanUserDialog({
  handle,
  banned,
  open,
  onOpenChange,
}: BanUserDialogProps) {
  const { t } = useTranslations();
  const ban = useBanUser();
  const unban = useUnbanUser();

  const mutation = banned ? unban : ban;

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={banned ? t('moderation.unbanUser') : t('moderation.banUser')}
      confirmLabel={
        banned
          ? t('moderation.unbanUserConfirm')
          : t('moderation.banUserConfirm')
      }
      pendingLabel={t('moderation.pending')}
      cancelLabel={banned ? t('common.cancel') : t('moderation.cancel')}
      variant={banned ? 'solid' : 'destructive'}
      pending={mutation.isPending}
      error={
        mutation.error
          ? t('moderation.error', {
              message: apiErrorMessage(t, mutation.error),
            })
          : undefined
      }
      onConfirm={() =>
        mutation.mutate({ handle }, { onSuccess: () => onOpenChange(false) })
      }
    />
  );
}
