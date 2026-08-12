import { Link, createFileRoute, useRouter } from '@tanstack/react-router';
import { Button } from '@repo/ui';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';

import { useCreateSprite } from '#/features/sprite/api/create-sprite';
import { SpriteForm } from '#/features/sprite/components/sprite-form';
import { apiErrorMessage } from '#/utils/api-error';
import { pageTitle } from '#/utils/document-title';

export const Route = createFileRoute('/_authenticated/sprites/new')({
  head: () => ({ meta: pageTitle(t('newSprite.title')) }),
  component: NewSprite,
});

function NewSprite() {
  const router = useRouter();
  const { t } = useTranslations();

  const create = useCreateSprite({
    onSuccess: () => router.navigate({ to: '/my-sprites' }),
  });

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-bold">{t('newSprite.title')}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {t('newSprite.subtitle')}
      </p>

      <div className="mt-8">
        <SpriteForm
          submitLabel={t('newSprite.submit')}
          pending={create.isPending}
          error={create.error ? apiErrorMessage(t, create.error) : null}
          onSubmit={(values) => create.mutate(values)}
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
