import { Link, createFileRoute, useRouter } from '@tanstack/react-router';
import { Button } from '@repo/ui';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';
import {
  SPRITE_DRAFT,
  SPRITE_PUBLISHED,
  spritePixels,
} from '@repo/contract/sprite';
import { z } from 'zod';

import { useCreateSprite } from '#/features/sprite/api/create-sprite';
import { LicenseNotice } from '#/features/sprite/components/license-notice';
import {
  EMPTY_SPRITE,
  SpriteForm,
} from '#/features/sprite/components/sprite-form';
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
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-bold">{t('newSprite.title')}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {t('newSprite.subtitle')}
      </p>
      {/* What the two buttons at the foot of the form do, said once and up
          here: « Enregistrer » is not a lesser « Publier », it is the other
          half of the choice — and the half that can still be changed. */}
      <p className="mt-2 text-sm text-muted-foreground">
        {t('newSprite.statusHint')}
      </p>
      {/* And what the first of the two buttons costs, which the hint above
          deliberately does not fold in: « pour de bon » is about the address,
          this is about the drawing itself leaving the author's hands. */}
      <div className="mt-2">
        <LicenseNotice message={t('sprite.license.notice')} />
      </div>

      <div className="mt-8">
        <SpriteForm
          // The drawing is copied, the title is not: the author names their own
          // version, and the server derives its address from that name.
          defaultValues={
            sprite ? { ...EMPTY_SPRITE, pixels: sprite } : undefined
          }
          // Two buttons rather than a field: where the sprite goes is what
          // pressing one of them does, and only this screen has the choice —
          // publishing being one-way, an edit has nothing left to decide.
          submitLabel={t('newSprite.submit')}
          secondarySubmit={{
            label: t('newSprite.submitDraft'),
            onSubmit: (values) =>
              create.mutate({ ...values, status: SPRITE_DRAFT }),
          }}
          pending={create.isPending}
          error={create.error ? apiErrorMessage(t, create.error) : null}
          onSubmit={(values) =>
            create.mutate({ ...values, status: SPRITE_PUBLISHED })
          }
          actions={
            <Button variant="ghost" asChild>
              <Link to="/my-sprites">{t('common.cancel')}</Link>
            </Button>
          }
        />
      </div>
    </main>
  );
}
