import { createFileRoute, useRouter } from '@tanstack/react-router';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';
import {
  SPRITE_DRAFT,
  SPRITE_PUBLISHED,
  spritePixels,
} from '@repo/contract/sprite';
import { z } from 'zod';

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
});

export const Route = createFileRoute('/_authenticated/sprites/new')({
  validateSearch: searchInput,
  head: () => ({ meta: pageTitle(t('newSprite.title')) }),
  component: NewSprite,
});

function NewSprite() {
  const router = useRouter();
  const { t } = useTranslations();
  const { sprite } = Route.useSearch();

  const create = useCreateSprite({
    onSuccess: () => router.navigate({ to: '/my-sprites' }),
  });

  return (
    <SpriteStudio
      heading={t('newSprite.title')}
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
          create.mutate({ ...values, status: SPRITE_PUBLISHED }),
      }}
      secondarySubmit={{
        label: t('newSprite.submitDraft'),
        onSubmit: (values) =>
          create.mutate({ ...values, status: SPRITE_DRAFT }),
      }}
    />
  );
}
