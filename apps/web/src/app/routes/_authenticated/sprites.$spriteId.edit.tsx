import { Link, createFileRoute, useRouter } from '@tanstack/react-router';
import { Button } from '@repo/ui';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';

import { useDeleteSprite } from '#/features/sprite/api/delete-sprite';
import {
  spriteQueryOptions,
  useSpriteQuery,
} from '#/features/sprite/api/get-sprite';
import { useUpdateSprite } from '#/features/sprite/api/update-sprite';
import { DeleteSpriteButton } from '#/features/sprite/components/delete-sprite-button';
import { SpriteForm } from '#/features/sprite/components/sprite-form';
import { MessageScreen } from '#/app/components/message-screen';
import { apiErrorCode, apiErrorMessage } from '#/utils/api-error';
import { pageTitle } from '#/utils/document-title';

export const Route = createFileRoute('/_authenticated/sprites/$spriteId/edit')({
  loader: ({ context: { queryClient }, params: { spriteId } }) => {
    void queryClient.prefetchQuery(spriteQueryOptions(spriteId));
  },
  head: () => ({ meta: pageTitle(t('editSprite.title')) }),
  component: EditSprite,
});

function EditSprite() {
  const { spriteId } = Route.useParams();
  const router = useRouter();
  const { t } = useTranslations();
  const sprite = useSpriteQuery(spriteId);

  const backToMySprites = () => router.navigate({ to: '/my-sprites' });
  const update = useUpdateSprite({ onSuccess: backToMySprites });
  const remove = useDeleteSprite({ onSuccess: backToMySprites });

  // Both mutations report in the same place: the form has one error slot, and
  // only one of the two can be in flight from a single set of controls.
  const failure = update.error ?? remove.error;

  // A whole screen rather than a block under the heading: an id nobody can
  // edit has no form to title. Only when the server says so, though — every
  // other failure is transient, and reporting a network outage as a sprite that
  // does not exist tells the visitor to give up on one that does.
  if (sprite.isError) {
    const missing = apiErrorCode(sprite.error) === 'NOT_FOUND';

    return (
      <MessageScreen
        title={missing ? t('editSprite.notFoundTitle') : t('appError.title')}
        description={
          missing ? t('editSprite.notFound') : apiErrorMessage(t, sprite.error)
        }
        actions={
          <Button variant="outline" asChild>
            <Link to="/my-sprites">{t('editSprite.back')}</Link>
          </Button>
        }
      />
    );
  }

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-bold">{t('editSprite.title')}</h1>
      {sprite.data && (
        // Read-only, and not a form field: the slug is derived once, on create,
        // and stays put so the links already shared keep working. A link
        // rather than a readout, because it is one — the author can follow it
        // to the page everyone else sees.
        <p className="mt-2 font-mono text-sm text-muted-foreground">
          <Link
            to="/$slug"
            params={{ slug: sprite.data.slug }}
            className="hover:underline"
          >
            {t('editSprite.slug', { slug: sprite.data.slug })}
          </Link>
        </p>
      )}

      <div className="mt-8">
        {sprite.isPending && (
          <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
        )}

        {sprite.data && (
          // Keyed on the id: `defaultValues` is only read when the form is
          // created, so navigating straight from one edit page to another needs
          // a remount to pick up the new sprite.
          <SpriteForm
            key={sprite.data.id}
            defaultValues={sprite.data}
            submitLabel={t('editSprite.submit')}
            pending={update.isPending}
            error={failure ? apiErrorMessage(t, failure) : null}
            onSubmit={(values) => update.mutate({ id: spriteId, ...values })}
            actions={
              <>
                <Button variant="ghost" asChild>
                  <Link to="/my-sprites">{t('common.cancel')}</Link>
                </Button>
                <DeleteSpriteButton
                  onConfirm={() => remove.mutate({ id: spriteId })}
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
