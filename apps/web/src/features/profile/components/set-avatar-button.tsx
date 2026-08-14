import { Button } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useMyProfileQuery } from '#/features/profile/api/get-profile';
import { useSetAvatar } from '#/features/profile/api/set-avatar';
import { apiErrorMessage } from '#/utils/api-error';

type SetAvatarButtonProps = {
  /** The drawing this page is about — the one being worn, or taken off. */
  spriteId: string;
};

/**
 * « En faire mon avatar », on the page of the drawing itself.
 *
 * There is no picker anywhere: an avatar is chosen where it can be seen at full
 * size, which is the moment somebody decides it is the drawing they want to be
 * known by. So this button is the whole feature, and the same button is the way
 * back — on the sprite already being worn it offers to take it off.
 *
 * It renders nothing until the reader's own profile has loaded, which is also
 * the answer to « is this one already my avatar »: the route has decided this
 * sprite is theirs, and this query decides what the label says.
 */
export function SetAvatarButton({ spriteId }: SetAvatarButtonProps) {
  const { t } = useTranslations();
  const myProfile = useMyProfileQuery();
  const setAvatar = useSetAvatar();

  if (!myProfile.data) return null;

  const isAvatar = myProfile.data.avatarSpriteId === spriteId;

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
        // Null is not « no avatar » — it is the drawing the seed makes, which
        // the account has had since it was opened. Nobody ends up faceless.
        onClick={() =>
          setAvatar.mutate({ spriteId: isAvatar ? null : spriteId })
        }
      >
        {isAvatar ? t('sprite.avatar.unset') : t('sprite.avatar.set')}
      </Button>
    </>
  );
}
