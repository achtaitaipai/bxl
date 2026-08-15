import { Button } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { SPRITE_PUBLISHED, type SpriteStatus } from '@repo/contract/sprite';

import { useMyProfileQuery } from '#/features/profile/api/get-profile';
import { useSetAvatar } from '#/features/profile/api/set-avatar';
import { apiErrorMessage } from '#/utils/api-error';

type SetAvatarButtonProps = {
  /** The drawing this page is about — the one being offered as a face. */
  spriteId: string;
  /** Whether it is out in the world yet: only a published drawing may be worn. */
  status: SpriteStatus;
};

/**
 * « En faire mon avatar », on the page of the drawing itself.
 *
 * There is no picker anywhere: an avatar is chosen where it can be seen at full
 * size, which is the moment somebody decides it is the drawing they want to be
 * known by. So this button is the whole feature.
 *
 * One gesture and no way back: an account changes face by wearing another
 * drawing, not by undressing. Which is why the sprite already being worn shows
 * nothing at all here — the button would only offer to press itself again.
 *
 * It renders nothing until the reader's own profile has loaded, which is what
 * answers « is this one already my avatar »: the route has decided this sprite
 * is theirs, and this query decides whether there is anything to offer.
 */
export function SetAvatarButton({ spriteId, status }: SetAvatarButtonProps) {
  const { t } = useTranslations();
  const myProfile = useMyProfileQuery();
  const setAvatar = useSetAvatar();

  if (!myProfile.data) return null;

  // Nothing on the drawing already worn, and nothing on a draft — an offer that
  // would be refused. « Publier » is the button right beside this one, and this
  // appears once it has been pressed.
  if (myProfile.data.avatarSpriteId === spriteId) return null;
  if (status !== SPRITE_PUBLISHED) return null;

  return (
    <>
      {setAvatar.error && (
        <p role="alert" className="text-xs text-destructive">
          {apiErrorMessage(t, setAvatar.error)}
        </p>
      )}
      <Button
        variant="ghost"
        size="sm"
        disabled={setAvatar.isPending}
        onClick={() => setAvatar.mutate({ spriteId })}
      >
        {t('sprite.avatar.set')}
      </Button>
    </>
  );
}
