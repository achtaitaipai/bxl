import { Link, createFileRoute, useRouter } from '@tanstack/react-router';
import { Button } from '@repo/ui';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';

import { useCreateJoke } from '#/features/joke/api/create-joke';
import { JokeForm } from '#/features/joke/components/joke-form';
import { apiErrorMessage } from '#/utils/api-error';
import { pageTitle } from '#/utils/document-title';

export const Route = createFileRoute('/_authenticated/jokes/new')({
  head: () => ({ meta: pageTitle(t('newJoke.title')) }),
  component: NewJoke,
});

function NewJoke() {
  const router = useRouter();
  const { t } = useTranslations();

  const create = useCreateJoke({
    onSuccess: () => router.navigate({ to: '/my-jokes' }),
  });

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-bold">{t('newJoke.title')}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {t('newJoke.subtitle')}
      </p>

      <div className="mt-8">
        <JokeForm
          submitLabel={t('newJoke.submit')}
          pending={create.isPending}
          error={create.error ? apiErrorMessage(t, create.error) : null}
          onSubmit={(values) => create.mutate(values)}
          actions={
            <Button variant="ghost" asChild>
              <Link to="/my-jokes">{t('common.cancel')}</Link>
            </Button>
          }
        />
      </div>
    </main>
  );
}
