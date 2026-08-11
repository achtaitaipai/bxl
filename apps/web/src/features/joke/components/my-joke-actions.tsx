import { Link } from '@tanstack/react-router';
import { Button } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useDeleteJoke } from '#/features/joke/api/delete-joke';
import { DeleteJokeButton } from '#/features/joke/components/delete-joke-button';
import { apiErrorMessage } from '#/utils/api-error';

type MyJokeActionsProps = {
  jokeId: string;
};

/**
 * The owner's controls for one row, its delete mutation included.
 *
 * One hook per row rather than one shared by the list: a mutation holds a
 * single `isPending` / `error` / `variables`, so a second delete started while
 * the first is in flight takes the pending state off the first row and drops
 * its error. Scoping the hook to the row is what keeps the two independent —
 * the same reason `LikeButton` owns its own.
 */
export function MyJokeActions({ jokeId }: MyJokeActionsProps) {
  const { t } = useTranslations();
  const remove = useDeleteJoke();

  return (
    <>
      {remove.error && (
        <p role="alert" className="text-xs text-destructive">
          {t('myJokes.deleteError', {
            message: apiErrorMessage(t, remove.error),
          })}
        </p>
      )}

      <Button variant="outline" size="sm" asChild>
        <Link to="/jokes/$jokeId/edit" params={{ jokeId }}>
          {t('common.edit')}
        </Link>
      </Button>

      <DeleteJokeButton
        onConfirm={() => remove.mutate({ id: jokeId })}
        pending={remove.isPending}
      />
    </>
  );
}
