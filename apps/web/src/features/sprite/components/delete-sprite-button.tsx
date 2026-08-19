import { ConfirmButton } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

type DeleteSpriteButtonProps = {
  onConfirm: () => void;
  pending: boolean;
};

/**
 * Deleting a drawing, behind the two clicks @repo/ui's `ConfirmButton` puts
 * there. All this adds is the wording — it is asked for from two places, and
 * neither should have to name the four labels itself.
 */
export function DeleteSpriteButton({
  onConfirm,
  pending,
}: DeleteSpriteButtonProps) {
  const { t } = useTranslations();

  return (
    <ConfirmButton
      label={t('common.delete')}
      confirmLabel={t('sprite.form.deleteConfirm')}
      pendingLabel={t('sprite.form.deletePending')}
      cancelLabel={t('common.cancel')}
      pending={pending}
      onConfirm={onConfirm}
    />
  );
}
