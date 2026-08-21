import { Button, ConfirmButton, ErrorText } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useBanUser, useUnbanUser } from '#/features/profile/api/ban-user';
import { apiErrorMessage } from '#/utils/api-error';

type ProfileModerationActionsProps = {
  handle: string;
  banned: boolean;
};

/**
 * Closing an account, and opening it again — on the account's own page.
 *
 * « Close » rather than « ban » on the label, because that is what happens:
 * every drawing goes out of the gallery, the page stops answering, and the door
 * shuts. `terms.moderation` already promised it in those words, which is the
 * sentence this control is the enforcement of.
 *
 * Two clicks to close and one to reopen, for the reason
 * `SpriteModerationActions` gives about the same asymmetry.
 */
export function ProfileModerationActions({
  handle,
  banned,
}: ProfileModerationActionsProps) {
  const { t } = useTranslations();
  const ban = useBanUser();
  const unban = useUnbanUser();

  const error = ban.error ?? unban.error;

  return (
    <div className="flex flex-col items-end gap-1">
      {error && (
        <ErrorText size="xs" className="text-right">
          {t('moderation.error', { message: apiErrorMessage(t, error) })}
        </ErrorText>
      )}

      {banned ? (
        <Button
          variant="ghost"
          size="sm"
          disabled={unban.isPending}
          onClick={() => unban.mutate({ handle })}
        >
          {t('moderation.unbanUser')}
        </Button>
      ) : (
        <ConfirmButton
          label={t('moderation.banUser')}
          confirmLabel={t('moderation.banUserConfirm')}
          pendingLabel={t('moderation.pending')}
          cancelLabel={t('moderation.cancel')}
          pending={ban.isPending}
          onConfirm={() => ban.mutate({ handle })}
        />
      )}
    </div>
  );
}
