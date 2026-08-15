import { useState } from 'react';
import { Button } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import {
  SPRITE_DRAFT,
  type SpriteCategory,
  type SpriteStatus,
} from '@repo/contract/sprite';

import { useDeleteSprite } from '#/features/sprite/api/delete-sprite';
import { usePublishSprite } from '#/features/sprite/api/publish-sprite';
import { DeleteSpriteButton } from '#/features/sprite/components/delete-sprite-button';
import { PublishConfirmDialog } from '#/features/sprite/components/publish-confirm-dialog';
import { apiErrorMessage } from '#/utils/api-error';

type SpriteOwnerActionsProps = {
  spriteId: string;
  /**
   * Both read back in the confirmation: which drawing is about to go out, and
   * the shelf it will go out on.
   */
  title: string;
  category: SpriteCategory;
  status: SpriteStatus;
  /**
   * Where the route sends the author once the drawing is gone. Theirs to decide
   * rather than this component's: deleting the sprite this page is about leaves
   * the reader standing on an address that has stopped resolving.
   */
  onDeleted: () => void | Promise<void>;
};

/**
 * What an author may do to their own drawing, on the drawing's own page.
 *
 * Here rather than beside a row in a list, which is where these two used to
 * live: a profile's first tab is a gallery of drawings and nothing else now,
 * drafts included, so the page a tile opens is the one place with room to say
 * what a gesture costs. Which is the other half of the move — publishing is the
 * one thing on this site nobody can take back, and it asks first, over the very
 * drawing it is about to release.
 *
 * One mutation hook per sprite, as everywhere else: a mutation holds a single
 * `isPending` and a single `error`, so they have to be scoped to what they are
 * about.
 */
export function SpriteOwnerActions({
  spriteId,
  title,
  category,
  status,
  onDeleted,
}: SpriteOwnerActionsProps) {
  const { t } = useTranslations();
  const [confirming, setConfirming] = useState(false);
  const publish = usePublishSprite();
  const remove = useDeleteSprite({ onSuccess: onDeleted });

  const isDraft = status === SPRITE_DRAFT;

  return (
    <>
      {/* `order-first` and the full width put this on a line of its own above
          the controls: the row it sits in wraps, and an error squeezed between
          two buttons is an error nobody reads. */}
      {(publish.error || remove.error) && (
        <p
          role="alert"
          className="order-first w-full text-right text-xs text-destructive"
        >
          {publish.error
            ? t('sprite.detail.publishError', {
                message: apiErrorMessage(t, publish.error),
              })
            : t('sprite.detail.deleteError', {
                message: apiErrorMessage(t, remove.error),
              })}
        </p>
      )}

      {/* Only ever on the way out: a published sprite has no control here,
          because there is nothing it could do. */}
      {isDraft && (
        <Button
          variant="ghost"
          size="sm"
          disabled={publish.isPending}
          onClick={() => setConfirming(true)}
        >
          {t('sprite.detail.publish')}
        </Button>
      )}

      <DeleteSpriteButton
        onConfirm={() => remove.mutate({ id: spriteId })}
        pending={remove.isPending}
      />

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
