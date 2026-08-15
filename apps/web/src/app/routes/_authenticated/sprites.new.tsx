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
} from '@repo/contract/sprite';
import { z } from 'zod';

import { useGoToMyProfile } from '#/features/profile/api/go-to-my-profile';
import { useCreateSprite } from '#/features/sprite/api/create-sprite';
import { SpriteStudio } from '#/features/sprite/components/sprite-studio';
import { EMPTY_SPRITE } from '#/features/sprite/form';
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

export const Route = createFileRoute('/_authenticated/sprites/new')({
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
      pending={create.isPending}
      error={create.error ? apiErrorMessage(t, create.error) : null}
      // Two buttons rather than a field: where the sprite goes is what pressing
      // one of them does. Publishing asks first — it is the gesture nothing
      // takes back, and the only one on this screen that does.
      submit={{
        label: t('newSprite.submit'),
        confirm: true,
        onSubmit: (values) =>
          create.mutate({ ...values, status: SPRITE_PUBLISHED, forkedFrom }),
      }}
      secondarySubmit={{
        label: t('newSprite.submitDraft'),
        onSubmit: (values) =>
          create.mutate({ ...values, status: SPRITE_DRAFT, forkedFrom }),
      }}
    />
  );
}
