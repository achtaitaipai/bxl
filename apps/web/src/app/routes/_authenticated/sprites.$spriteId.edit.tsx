import { Link, createFileRoute, useRouter } from '@tanstack/react-router';
import { Button } from '@repo/ui';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';
import { SPRITE_DRAFT } from '@repo/contract/sprite';

import { useDeleteSprite } from '#/features/sprite/api/delete-sprite';
import {
  spriteQueryOptions,
  useSpriteQuery,
} from '#/features/sprite/api/get-sprite';
import { useInvalidateSprites } from '#/features/sprite/api/invalidate-sprites';
import { usePublishSprite } from '#/features/sprite/api/publish-sprite';
import { useUpdateSprite } from '#/features/sprite/api/update-sprite';
import { DeleteSpriteButton } from '#/features/sprite/components/delete-sprite-button';
import { LicenseNotice } from '#/features/sprite/components/license-notice';
import {
  SpriteForm,
  type SpriteFormValues,
} from '#/features/sprite/components/sprite-form';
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
  const invalidateSprites = useInvalidateSprites();
  // Neither an `onSuccess` nor an invalidation on the update: the two buttons
  // below end differently — one leaves, the other publishes first — so both the
  // navigation and the refresh belong to the gesture rather than to the save.
  const update = useUpdateSprite({ invalidate: false });
  const publish = usePublishSprite();
  const remove = useDeleteSprite({ onSuccess: backToMySprites });

  /**
   * Saves, then — for the second button — publishes what was just saved.
   *
   * In this order, and awaited: publishing a draft from here has to carry the
   * edits that are on screen, or « enregistrer et publier » would publish the
   * version the author has just changed. And it is the publish that can be
   * refused — the drawing may have been published by someone else meanwhile —
   * so a failure there leaves the author on a saved sprite, still a draft, with
   * the reason in the form's error slot.
   *
   * One invalidation at the end, whichever way it ended: the publish carries
   * its own, and the save alone has none, so the lists are refreshed once for a
   * gesture rather than once per mutation it took.
   */
  const save = (values: SpriteFormValues, thenPublish: boolean) => {
    void (async () => {
      try {
        await update.mutateAsync({ id: spriteId, ...values });
        if (thenPublish) await publish.mutateAsync({ id: spriteId });
        else await invalidateSprites();
        await backToMySprites();
      } catch {
        // Reported through the mutations' own `error`, just below.
      }
    })();
  };

  // Every mutation reports in the same place: the form has one error slot, and
  // only one set of controls can be in flight at a time.
  const failure = update.error ?? publish.error ?? remove.error;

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

      {/* Only while there is something left to publish — the same condition the
          second submit button carries below, because this is what pressing it
          does. A sprite already out there has been released; saying so again
          over a form that can only retitle it would read as a warning about the
          save. */}
      {sprite.data?.status === SPRITE_DRAFT && (
        <div className="mt-2">
          <LicenseNotice message={t('sprite.license.notice')} />
        </div>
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
            // Only while there is something to publish: a sprite already out
            // there has no second gesture, publishing being one-way.
            secondarySubmit={
              sprite.data.status === SPRITE_DRAFT
                ? {
                    label: t('editSprite.publish'),
                    onSubmit: (values) => save(values, true),
                  }
                : undefined
            }
            pending={update.isPending || publish.isPending}
            error={failure ? apiErrorMessage(t, failure) : null}
            onSubmit={(values) => save(values, false)}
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
