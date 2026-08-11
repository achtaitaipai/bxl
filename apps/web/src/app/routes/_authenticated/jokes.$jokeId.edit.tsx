import { Link, createFileRoute, useRouter } from '@tanstack/react-router';
import { Button } from '@repo/ui';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';

import { useDeleteJoke } from '#/features/joke/api/delete-joke';
import { jokeQueryOptions, useJokeQuery } from '#/features/joke/api/get-joke';
import { useUpdateJoke } from '#/features/joke/api/update-joke';
import { DeleteJokeButton } from '#/features/joke/components/delete-joke-button';
import { JokeForm } from '#/features/joke/components/joke-form';
import { MessageScreen } from '#/app/components/message-screen';
import { apiErrorCode, apiErrorMessage } from '#/utils/api-error';
import { pageTitle } from '#/utils/document-title';

export const Route = createFileRoute('/_authenticated/jokes/$jokeId/edit')({
  loader: ({ context: { queryClient }, params: { jokeId } }) => {
    void queryClient.prefetchQuery(jokeQueryOptions(jokeId));
  },
  head: () => ({ meta: pageTitle(t('editJoke.title')) }),
  component: EditJoke,
});

function EditJoke() {
  const { jokeId } = Route.useParams();
  const router = useRouter();
  const { t } = useTranslations();
  const joke = useJokeQuery(jokeId);

  const backToMyJokes = () => router.navigate({ to: '/my-jokes' });
  const update = useUpdateJoke({ onSuccess: backToMyJokes });
  const remove = useDeleteJoke({ onSuccess: backToMyJokes });

  // Both mutations report in the same place: the form has one error slot, and
  // only one of the two can be in flight from a single set of controls.
  const failure = update.error ?? remove.error;

  // A whole screen rather than a block under the heading: an id nobody can
  // edit has no form to title. Only when the server says so, though — every
  // other failure is transient, and reporting a network outage as a joke that
  // does not exist tells the visitor to give up on one that does.
  if (joke.isError) {
    const missing = apiErrorCode(joke.error) === 'NOT_FOUND';

    return (
      <MessageScreen
        title={missing ? t('editJoke.notFoundTitle') : t('appError.title')}
        description={
          missing ? t('editJoke.notFound') : apiErrorMessage(t, joke.error)
        }
        actions={
          <Button variant="outline" asChild>
            <Link to="/my-jokes">{t('editJoke.back')}</Link>
          </Button>
        }
      />
    );
  }

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-bold">{t('editJoke.title')}</h1>

      <div className="mt-8">
        {joke.isPending && (
          <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
        )}

        {joke.data && (
          // Keyed on the id: `defaultValues` is only read when the form is
          // created, so navigating straight from one edit page to another needs
          // a remount to pick up the new joke.
          <JokeForm
            key={joke.data.id}
            defaultValues={joke.data}
            submitLabel={t('editJoke.submit')}
            pending={update.isPending}
            error={failure ? apiErrorMessage(t, failure) : null}
            onSubmit={(values) => update.mutate({ id: jokeId, ...values })}
            actions={
              <>
                <Button variant="ghost" asChild>
                  <Link to="/my-jokes">{t('common.cancel')}</Link>
                </Button>
                <DeleteJokeButton
                  onConfirm={() => remove.mutate({ id: jokeId })}
                  pending={remove.isPending}
                />
              </>
            }
          />
        )}
      </div>
    </main>
  );
}
