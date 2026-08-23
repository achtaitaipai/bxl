import { ConfirmDialog } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useClaimSprite } from '#/features/sprite/api/claim-sprite';
import { apiErrorMessage } from '#/utils/api-error';

type ClaimSpriteDialogProps = {
  spriteId: string;
  /**
   * Controlled, and mandatory: the item that opens this is in the fiche's
   * « ⋯ », and Ark dismisses that menu on select — see `BanSpriteDialog`.
   */
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * « Promise you drew this one? » — yes or no.
 *
 * The one dialog in this app whose buttons answer a question instead of naming
 * an act, and the exception is the point. Everywhere else the reader is asked to
 * confirm something the server can check; here nothing can be checked. The
 * drawings this gallery inherited were made under one shared account that kept
 * no record of who was at the keyboard, so what the app is asking for is
 * somebody's word — and « Yes, I drew it » is the sentence a person can either
 * mean or not, where « Claim » would be a button they merely pressed.
 *
 * `description` still says what it costs, because the honesty runs both ways:
 * the drawing becomes theirs to edit and to delete, and nothing takes it back.
 *
 * `solid` rather than the default `destructive`: nothing is being destroyed, and
 * a red button would be the interface disagreeing with the answer it is asking
 * for.
 */
export function ClaimSpriteDialog({
  spriteId,
  open,
  onOpenChange,
}: ClaimSpriteDialogProps) {
  const { t } = useTranslations();
  const claim = useClaimSprite();

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('sprite.claim.title')}
      description={t('sprite.claim.description')}
      confirmLabel={t('sprite.claim.confirm')}
      pendingLabel={t('sprite.claim.pending')}
      cancelLabel={t('sprite.claim.cancel')}
      variant="solid"
      pending={claim.isPending}
      error={
        claim.error
          ? t('sprite.claim.error', {
              message: apiErrorMessage(t, claim.error),
            })
          : undefined
      }
      // Closed by the answer rather than by the caller, as every dialog here is:
      // the page under it has just gained a byline, and the question it was
      // asking has been answered.
      onConfirm={() =>
        claim.mutate({ id: spriteId }, { onSuccess: () => onOpenChange(false) })
      }
    />
  );
}
