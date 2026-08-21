import { Button, ConfirmButton, ErrorText } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useBanSprite, useUnbanSprite } from '#/features/sprite/api/ban-sprite';
import { apiErrorMessage } from '#/utils/api-error';

type SpriteModerationActionsProps = {
  spriteId: string;
  /**
   * Why this drawing is one only a moderator can see, or `null`.
   *
   * `'author'` is the case worth carrying rather than folding into a boolean:
   * the sprite is hidden because the account that drew it was closed, and
   * unbanning it *here* would undo the wrong ban — so there is nothing to offer
   * on this page, and the badge above says so on its own.
   */
  banned: 'sprite' | 'author' | null;
};

/**
 * What a moderator may do to somebody else's drawing, on the drawing's own page.
 *
 * In `features/sprite` rather than a `features/moderation` of its own, and the
 * lint config is what decides it: one feature never imports another, and the
 * mutation has to reach `useInvalidateSprites`. The same call the codebase made
 * about `SetAvatarButton` — a profile write that lives in `features/profile` and
 * is composed onto this page by the route.
 *
 * One control, and it is asymmetric on purpose. Banning is two clicks, because
 * it takes somebody's work away from them without telling them; unbanning is
 * one, because it undoes that. `ConfirmButton` names the act on both of its
 * labels rather than asking a question — a moderator who has forgotten what they
 * armed can read it off the button.
 */
export function SpriteModerationActions({
  spriteId,
  banned,
}: SpriteModerationActionsProps) {
  const { t } = useTranslations();
  const ban = useBanSprite();
  const unban = useUnbanSprite();

  // Nothing to offer: the drawing is out of the world because its author is,
  // and that is undone from their profile.
  if (banned === 'author') return null;

  const error = ban.error ?? unban.error;

  return (
    <>
      {/* `order-first` and the full width put this on a line of its own above
          the controls, exactly as `SpriteOwnerActions` does: the row wraps, and
          an error squeezed between two buttons is an error nobody reads. */}
      {error && (
        <ErrorText size="xs" className="order-first w-full text-right">
          {t('moderation.error', { message: apiErrorMessage(t, error) })}
        </ErrorText>
      )}

      {banned ? (
        <Button
          variant="ghost"
          size="sm"
          disabled={unban.isPending}
          onClick={() => unban.mutate({ id: spriteId })}
        >
          {t('moderation.unbanSprite')}
        </Button>
      ) : (
        <ConfirmButton
          label={t('moderation.banSprite')}
          confirmLabel={t('moderation.banSpriteConfirm')}
          pendingLabel={t('moderation.pending')}
          cancelLabel={t('moderation.cancel')}
          pending={ban.isPending}
          onConfirm={() => ban.mutate({ id: spriteId })}
        />
      )}
    </>
  );
}
