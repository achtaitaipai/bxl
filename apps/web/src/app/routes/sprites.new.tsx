import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';
import {
  SPRITE_DRAFT,
  SPRITE_PUBLISHED,
  spriteCategoryInput,
  spriteId,
  spritePixels,
  spriteTitle,
  type SpriteStatus,
} from '@repo/contract/sprite';
import { z } from 'zod';

import { useEnsureSession } from '#/features/auth/api/ensure-session';
import { useGoToMyProfile } from '#/features/profile/api/go-to-my-profile';
import { useCreateSprite } from '#/features/sprite/api/create-sprite';
import { SpriteStudio } from '#/features/sprite/components/sprite-studio';
import { EMPTY_SPRITE, type SpriteFormValues } from '#/features/sprite/form';
import { randomSpriteTitle } from '#/features/sprite/random-title';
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
  // The rest of the form, filled in from the drawing being taken up: a fork is
  // a version of something, so it starts under the name and on the shelf its
  // parent had, and the author edits from there rather than from nothing.
  //
  // The same schemas the procedure validates with, `.catch` and all: a title
  // too long or a category that no longer exists falls back to what an empty
  // artboard opens on, rather than throwing at a visitor who came here to draw.
  title: spriteTitle.optional().catch(undefined),
  category: spriteCategoryInput.optional().catch(undefined),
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

/**
 * The artboard, open to anybody.
 *
 * Outside `_authenticated/`, and that is the whole point: this screen makes no
 * request until one of its two buttons is pressed — the form holds the drawing,
 * the title and the category in the browser — so there was nothing for a guard
 * to protect, and everything for it to cost. It stood between « draw a sprite »
 * and drawing, at the moment somebody had just decided to.
 *
 * The session is opened by the save instead, and by nothing else: see
 * `useEnsureSession`. A visitor who opens this page, draws for ten minutes and
 * closes the tab leaves no row behind — which is the other half of what moving
 * the door buys, and the reason it is opened here rather than on mount.
 *
 * `/sprites/$spriteId/edit` stays behind the guard, and the two are not the
 * same case: that screen opens somebody's own draft, which means reading a row
 * that is theirs. This one opens an empty canvas.
 */
export const Route = createFileRoute('/sprites/new')({
  validateSearch: searchInput,
  head: () => ({ meta: pageTitle(t('newSprite.title')) }),
  component: NewSprite,
});

function NewSprite() {
  const { t } = useTranslations();
  const { sprite, title, category, from } = Route.useSearch();

  // The author's own page, which is where a saved drawing now lands — a draft
  // in the strip only they see, a published one among the tiles.
  const goToMyProfile = useGoToMyProfile();

  const create = useCreateSprite({ onSuccess: goToMyProfile });
  // Read here rather than inside the studio: the shell is the only tier allowed
  // to touch `features/auth`, and this route is the shell.
  const session = useEnsureSession();
  // Why a press did not become a sprite, when the session was the half that
  // failed. Held here rather than on the hook, so that it is this press's and
  // is gone the moment the next one starts — see `useEnsureSession`.
  const [sessionFailure, setSessionFailure] = useState<string | null>(null);

  // Drawn once, when the screen opens, and never again while it is up: a name
  // that changed under a rerender would be a name the author cannot decide to
  // keep. A lazy initial state rather than a `useMemo`, which is a cache and is
  // allowed to forget.
  const [suggestedTitle] = useState(randomSpriteTitle);

  // The parentage rides along with whichever of the two buttons is pressed:
  // it is a fact about the drawing, not about where the author decided to send
  // it. A sprite saved as a draft and published a week later is still the fork
  // it was made as — `publishSprite` moves the status and touches nothing else.
  //
  // Only when the artboard actually opened on the drawing it names: a `from=`
  // arriving alone, or beside a drawing the schema refused, would claim a
  // lineage for whatever the author drew from scratch on the empty canvas.
  const forkedFrom = sprite ? from : undefined;

  /**
   * What both buttons do: a session first, then the sprite.
   *
   * In that order and awaited, because the second half needs the first — the
   * procedure is a `protectedProcedure` and a save without a session is a 401.
   * For everybody who already has one this is a cache lookup and the drawing
   * leaves on the same click; for everybody else it is one request against our
   * own API, which is what lets the artboard stay exactly where it is.
   *
   * Nothing is sent when that fails: the reason is in the error slot under the
   * form, and the drawing is still on screen to try again with.
   */
  const save = (values: SpriteFormValues, status: SpriteStatus) => {
    void (async () => {
      setSessionFailure(null);
      const refused = await session.ensure();

      if (refused) setSessionFailure(refused);
      else create.mutate({ ...values, status, forkedFrom });
    })();
  };

  return (
    <SpriteStudio
      heading={t('newSprite.title')}
      onCancel={() => void goToMyProfile()}
      // Everything the fiche handed over, on the fields it belongs to — and a
      // starting point of this screen's own wherever it handed nothing. What
      // came from the fiche hangs off the drawing: a title arriving on its own
      // names nothing, so it is read only beside the sprite it was the title
      // of, the way `from` is.
      //
      // The one field that is never left blank is the title. A fork keeps its
      // parent's, a drawing from scratch gets a suggestion, and both are there
      // to be typed over. Two sprites may well end up with the same name, and
      // that is fine: the server derives the address from it and suffixes the
      // second — see `claimSlug` in `@repo/api`.
      defaultValues={{
        ...EMPTY_SPRITE,
        pixels: sprite ?? EMPTY_SPRITE.pixels,
        title: (sprite ? title : undefined) ?? suggestedTitle,
        category: (sprite ? category : undefined) ?? EMPTY_SPRITE.category,
      }}
      pending={session.isPending || create.isPending}
      // The two things that can go wrong, and the session first: `save` clears
      // that one before it starts, so what is here is the current press's,
      // where `create.error` is whatever the last mutation left behind. Only
      // one of them can be true of a given press anyway — nothing is sent
      // without a session — but the order is what keeps that true after a
      // failure the reader has not pressed past yet.
      //
      // The session's reason arrives worded: `useEnsureSession` has two
      // failures to tell apart, an anonymous sign-in the API refused — « try
      // again in 43 seconds » — and a session it could not read at all.
      error={
        sessionFailure ??
        (create.error && apiErrorMessage(t, create.error)) ??
        null
      }
      // Two buttons rather than a field: where the sprite goes is what pressing
      // one of them does. Both open the dialog that asks for the title and the
      // category; publishing is the one that says what it costs there, being
      // the gesture nothing takes back.
      submit={{
        label: t('newSprite.submit'),
        publishes: true,
        onSubmit: (values) => save(values, SPRITE_PUBLISHED),
      }}
      secondarySubmit={{
        label: t('newSprite.submitDraft'),
        onSubmit: (values) => save(values, SPRITE_DRAFT),
      }}
    />
  );
}
