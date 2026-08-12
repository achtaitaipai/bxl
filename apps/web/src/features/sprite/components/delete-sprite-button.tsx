import { useState } from 'react';
import { Button } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

type DeleteSpriteButtonProps = {
  onConfirm: () => void;
  pending: boolean;
};

/**
 * Two-step delete: the first click arms the button, the second one deletes.
 * Cheaper than a modal, and it keeps the destructive action one click away from
 * an accidental tap.
 */
export function DeleteSpriteButton({
  onConfirm,
  pending,
}: DeleteSpriteButtonProps) {
  const { t } = useTranslations();
  const [armed, setArmed] = useState(false);

  if (!armed) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setArmed(true)}>
        {t('common.delete')}
      </Button>
    );
  }

  return (
    <>
      <Button
        variant="destructive"
        size="sm"
        onClick={onConfirm}
        disabled={pending}
      >
        {pending
          ? t('sprite.form.deletePending')
          : t('sprite.form.deleteConfirm')}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setArmed(false)}
        disabled={pending}
      >
        {t('common.cancel')}
      </Button>
    </>
  );
}
