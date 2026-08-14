import { createFileRoute } from '@tanstack/react-router';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';
import {
  SPRITE_DRAFT,
  SPRITE_PUBLISHED,
  spriteId,
  spritePixels,
} from '@repo/contract/sprite';
import { z } from 'zod';

import { useGoToMyProfile } from '#/features/profile/api/go-to-my-profile';
import { useCreateSprite } from '#/features/sprite/api/create-sprite';
import { SpriteStudio } from '#/features/sprite/components/sprite-studio';
import { EMPTY_SPRITE } from '#/features/sprite/form';
import { apiErrorMessage } from '#/utils/api-error';
import { pageTitle } from '#/utils/document-title';

// A drawing to start from, which is how one sprite is made out of another: the
// fiche links here with the sprite it is showing. The value is the drawing
// itself rather than an id, so the editor opens on it without a round-trip —
// and the schema is the one the procedure validates with, so anything else in
// the URL is not a drawing. `.catch` makes such a value open an empty artboard
// instead of throwing: the visitor came here to draw either way.
const searchInput = z.object({
  sprite: spritePixels.optional().catch(undefined),
  // And which sprite that drawing came off, when it came off one. The drawing
  // above is what the editor opens on; this is what the *record* is made of,
  // and it is why the fiche can say how many times it has been taken up.
  //
  // Two fields rather than an id alone, deliberately: the artboard fills in
  // without a round trip, and a parent that has since gone away costs the
  // author a lineage rather than the drawing they came here to work on — the
  // server drops it in that case, and `.catch` does the same to a forged value.
  from: spriteId.optional().catch(undefined),
});

export const Route = createFileRoute('/_authenticated/sprites/new')({
  validateSearch: searchInput,
  head: () => ({ meta: pageTitle(t('newSprite.title')) }),
  component: NewSprite,
});

function NewSprite() {
  const { t } = useTranslations();
  const { sprite, from } = Route.useSearch();

  // The author's own page, which is where a saved drawing now lands — a draft
  // in the strip only they see, a published one among the tiles.
  const goToMyProfile = useGoToMyProfile();

  const create = useCreateSprite({ onSuccess: goToMyProfile });

  // The parentage rides along with whichever of the two buttons is pressed:
  // it is a fact about the drawing, not about where the author decided to send
  // it. A sprite saved as a draft and published a week later is still the fork
  // it was made as — `publishSprite` moves the status and touches nothing else.
  //
  // Only when the artboard actually opened on the drawing it names: a `from=`
  // arriving alone, or beside a drawing the schema refused, would claim a
  // lineage for whatever the author drew from scratch on the empty canvas.
  const forkedFrom = sprite ? from : undefined;

  return (
    <SpriteStudio
      heading={t('newSprite.title')}
      onCancel={() => void goToMyProfile()}
      // The drawing is copied, the title is not: the author names their own
      // version, and the server derives its address from that name.
      defaultValues={sprite ? { ...EMPTY_SPRITE, pixels: sprite } : undefined}
      pending={create.isPending}
      error={create.error ? apiErrorMessage(t, create.error) : null}
      // Two buttons rather than a field: where the sprite goes is what pressing
      // one of them does. Publishing asks first — it is the gesture nothing
      // takes back, and the only one on this screen that does.
      submit={{
        label: t('newSprite.submit'),
        confirm: true,
        onSubmit: (values) =>
          create.mutate({ ...values, status: SPRITE_PUBLISHED, forkedFrom }),
      }}
      secondarySubmit={{
        label: t('newSprite.submitDraft'),
        onSubmit: (values) =>
          create.mutate({ ...values, status: SPRITE_DRAFT, forkedFrom }),
      }}
    />
  );
}
