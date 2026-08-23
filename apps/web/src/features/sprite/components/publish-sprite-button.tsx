import { useState } from 'react';
import { Button, ErrorText } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import {
  SPRITE_DRAFT,
  type SpriteCategory,
  type SpriteStatus,
} from '@repo/contract/sprite';

import { usePublishSprite } from '#/features/sprite/api/publish-sprite';
import { PublishConfirmDialog } from '#/features/sprite/components/publish-confirm-dialog';
import { apiErrorMessage } from '#/utils/api-error';

type PublishSpriteButtonProps = {
  spriteId: string;
  /**
   * Both read back in the confirmation: which drawing is about to go out, and
   * the shelf it will go out on.
   */
  title: string;
  category: SpriteCategory;
  status: SpriteStatus;
};

/**
 * Releasing a drawing, on the drawing's own page.
 *
 * Here rather than beside a row in a list, which is where this used to live: a
 * profile's first tab is a gallery of drawings and nothing else now, drafts
 * included, so the page a tile opens is the one place with room to say what a
 * gesture costs. Which is the other half of the move — publishing is the one
 * thing on this site nobody can take back, and it asks first, over the very
 * drawing it is about to release.
 *
 * A button rather than an item of the fiche's « ⋯ », where « edit », « delete »
 * and the moderator's own verbs went: this is the one thing a draft is waiting
 * for, and a control that is the point of the page does not belong behind three
 * dots.
 */
export function PublishSpriteButton({
  spriteId,
  title,
  category,
  status,
}: PublishSpriteButtonProps) {
  const { t } = useTranslations();
  const [confirming, setConfirming] = useState(false);
  const publish = usePublishSprite();

  // Only ever on the way out: a published sprite has nothing to offer here,
  // because there is nothing this could do.
  if (status !== SPRITE_DRAFT) return null;

  return (
    <>
      {/* `order-first` and the full width put this on a line of its own above
          the controls: the row it sits in wraps, and an error squeezed between
          two buttons is an error nobody reads. */}
      {publish.error && (
        <ErrorText size="xs" className="order-first w-full text-right">
          {t('sprite.detail.publishError', {
            message: apiErrorMessage(t, publish.error),
          })}
        </ErrorText>
      )}

      <Button
        variant="ghost"
        size="sm"
        disabled={publish.isPending}
        onClick={() => setConfirming(true)}
      >
        {t('sprite.detail.publish')}
      </Button>

      {/* The same question the studio asks, and literally the same dialog:
          whichever screen an author publishes from, what it costs is said once
          and said the same. */}
      <PublishConfirmDialog
        sprite={confirming ? { title, category } : null}
        pending={publish.isPending}
        onConfirm={() => {
          publish.mutate({ id: spriteId });
          setConfirming(false);
        }}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}
