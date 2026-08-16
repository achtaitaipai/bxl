import { Link, createFileRoute, redirect } from '@tanstack/react-router';
import { Button } from '@repo/ui';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';
import { SPRITE_DRAFT } from '@repo/contract/sprite';

import { useGoToMyProfile } from '#/features/profile/api/go-to-my-profile';
import { useDeleteSprite } from '#/features/sprite/api/delete-sprite';
import {
  spriteQueryOptions,
  useSpriteQuery,
} from '#/features/sprite/api/get-sprite';
import { useInvalidateSprites } from '#/features/sprite/api/invalidate-sprites';
import { usePublishSprite } from '#/features/sprite/api/publish-sprite';
import { useUpdateSprite } from '#/features/sprite/api/update-sprite';
import { DeleteSpriteButton } from '#/features/sprite/components/delete-sprite-button';
import { SpriteStudio } from '#/features/sprite/components/sprite-studio';
import type { SpriteFormValues } from '#/features/sprite/form';
import { MessageScreen } from '#/app/components/message-screen';
import { useBackTo } from '#/hooks/use-back-to';
import { apiErrorCode, apiErrorMessage } from '#/utils/api-error';
import { pageTitle } from '#/utils/document-title';

/**
 * The artboard of a sprite that is still the author's own business.
 *
 * A draft's screen, and only a draft's: once a sprite is out there its drawing
 * is final, and what is left to say about it — the title, the category — is two
 * fields the fiche opens in a dialog. So a published id does not open a studio
 * with a dead artboard in it, it goes to the page where the gesture actually
 * lives. See `EditSpriteDialog`.
 */
export const Route = createFileRoute('/_authenticated/sprites/$spriteId/edit')({
  // Awaited, where this used to hand the query off and render: whether this
  // route may show at all is in the answer, and a redirect decided after the
  // studio has painted is a screen that flashes.
  loader: async ({ context: { queryClient }, params: { spriteId } }) => {
    const sprite = await queryClient
      .ensureQueryData(spriteQueryOptions(spriteId))
      // An id that names nothing, or nothing of theirs. Swallowed rather than
      // rethrown: the component has a screen for it, which says which of the two
      // it was — see its `sprite.isError` branch — and the query holds the
      // failure either way.
      .catch(() => null);

    if (sprite && sprite.status !== SPRITE_DRAFT) {
      throw redirect({ to: '/$slug', params: { slug: sprite.slug } });
    }
  },
  head: () => ({ meta: pageTitle(t('editSprite.title')) }),
  component: EditSprite,
});

function EditSprite() {
  const { spriteId } = Route.useParams();
  const { t } = useTranslations();
  const sprite = useSpriteQuery(spriteId);
  // This screen, for the fiche the author can open from it to come back to —
  // read off the address rather than written out, so the id is escaped the way
  // the router escaped it on the way in.
  const from = useBackTo();

  // Where every gesture on this screen ends — see `useGoToMyProfile`.
  const backToMyProfile = useGoToMyProfile();
  const invalidateSprites = useInvalidateSprites();
  // Neither an `onSuccess` nor an invalidation on the update: the two buttons
  // below end differently — one leaves, the other publishes first — so both the
  // navigation and the refresh belong to the gesture rather than to the save.
  const update = useUpdateSprite({ invalidate: false });
  const publish = usePublishSprite();
  const remove = useDeleteSprite({ onSuccess: backToMyProfile });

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
          <Button variant="outline" onClick={() => void backToMyProfile()}>
            {t('editSprite.back')}
          </Button>
        }
      />
    );
  }

  // The screen is the artboard, and there is nothing to draw on until the
  // sprite is here. A line rather than a skeleton: this is one query against a
  // warmed cache, and the studio that follows is the page itself.
  if (sprite.isPending) {
    return (
      <main className="flex min-h-[calc(100dvh-var(--app-header))] items-center justify-center px-4">
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      </main>
    );
  }

  const isDraft = sprite.data.status === SPRITE_DRAFT;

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
   * Below the two guards above, rather than at the top of the component, because
   * it saves what the studio it is handed to holds. A plain function, so nothing
   * about hook order rides on it.
   *
   * The drawing goes with it, unconditionally: the loader only lets a draft this
   * far, and on a draft the artboard is live. If the sprite went out from
   * another tab in the meantime the server refuses the field — the drawing being
   * final past publication — and the refusal lands in the form's error slot,
   * which is the honest end for a screen whose whole subject just stopped being
   * editable.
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
        await backToMyProfile();
      } catch {
        // Reported through the mutations' own `error`, just above.
      }
    })();
  };

  return (
    // Keyed on the id: `defaultValues` is only read when the form is created,
    // so navigating straight from one edit page to another needs a remount to
    // pick up the new sprite.
    <SpriteStudio
      key={sprite.data.id}
      onCancel={() => void backToMyProfile()}
      heading={t('editSprite.title')}
      defaultValues={sprite.data}
      meta={
        <>
          {/* The author is editing something nobody else can reach yet, which
              is what the second button below is about. Which is every sprite
              this screen opens on — the loader sends the others to their own
              page — but read off the row rather than assumed: a sprite
              published from another tab must not go on saying otherwise. */}
          {isDraft && <>{t('sprite.status.draft')} · </>}
          {/* Read-only, and not a form field: the slug is derived once, on
              create, and stays put so the links already shared keep working. A
              link rather than a readout, because it is one — the author can
              follow it to the page everyone else sees. Not in capitals with
              the rest of the line: it is an address, and an address is typed
              the way it is written. */}
          <Link
            to="/$slug"
            params={{ slug: sprite.data.slug }}
            // …and back here afterwards, rather than to the home the author was
            // not on: they are in the middle of an edit.
            state={{ from }}
            className="normal-case hover:text-foreground hover:underline"
          >
            {t('editSprite.slug', { slug: sprite.data.slug })}
          </Link>
        </>
      }
      submit={{
        label: t('editSprite.submit'),
        onSubmit: (values) => save(values, false),
      }}
      // Only while there is something to publish: a sprite already out there
      // has no second gesture, publishing being one-way. And it asks first,
      // like the create screen's own publishing button — this one saves on the
      // way, but what it costs is the same.
      secondarySubmit={
        isDraft
          ? {
              label: t('editSprite.publish'),
              confirm: true,
              onSubmit: (values) => save(values, true),
            }
          : undefined
      }
      pending={update.isPending || publish.isPending}
      error={failure ? apiErrorMessage(t, failure) : null}
      actions={
        <DeleteSpriteButton
          onConfirm={() => remove.mutate({ id: spriteId })}
          pending={remove.isPending}
        />
      }
    />
  );
}
