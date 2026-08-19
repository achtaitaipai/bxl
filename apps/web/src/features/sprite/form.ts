import { createEmptySprite } from '@repo/ui';
import {
  createSpriteInput,
  updateSpriteInput,
  type CreateSpriteInput,
  type SpriteCategory,
} from '@repo/contract/sprite';
import type { z } from 'zod';

/*
 * What an author fills in, whichever screen they fill it in on — the boxed form
 * of the edit screen and the studio of the create screen hold the same three
 * values, and validate them against the same schema.
 */

/**
 * The sprite as these forms hold it — the status aside.
 *
 * Not a field: where the sprite goes is said by the button that was pressed,
 * and only the create screen has two answers to give. The schema keeps its
 * default, so a caller that submits these three values alone still publishes.
 */
export const spriteFormInput = createSpriteInput.omit({ status: true });

export type SpriteFormValues = Omit<CreateSpriteInput, 'status'>;

/**
 * The same three values while they are still being filled in.
 *
 * One field differs from the values above, and only until it is answered: a
 * category is chosen, never defaulted — a form that opens on the first shelf of
 * the list publishes half the site under it — so the select starts on nothing,
 * which the schema refuses and no submitted sprite can carry.
 */
export type SpriteFormState = Omit<SpriteFormValues, 'category'> & {
  category: SpriteCategory | '';
};

/**
 * What a form starts on when nothing is handed to it. Exported because the
 * new-sprite route builds on it: a drawing copied from another sprite is this,
 * with its `pixels` replaced.
 */
export const EMPTY_SPRITE: SpriteFormState = {
  title: '',
  // An untouched canvas, which is a publishable drawing like any other — see
  // `spritePixels` in `@repo/contract`.
  pixels: createEmptySprite(),
  // Nothing chosen, for the reason `SpriteFormState` gives.
  category: '',
};

/**
 * What is left to edit once the sprite is out there: the two things said *about*
 * a drawing, the drawing itself being final past publication.
 *
 * Cut out of `updateSpriteInput` rather than restated, the way `countSpritesInput`
 * is cut out of the list's own input: this is that procedure's payload with the
 * two fields the dialog does not hold taken off — the id, which is the address it
 * is opened from, and the drawing, which is the field it may not carry. A rule
 * added to the title over there arrives here without anyone remembering to
 * carry it.
 */
export const spriteDetailsInput = updateSpriteInput.omit({
  id: true,
  pixels: true,
});

export type SpriteDetailsValues = z.infer<typeof spriteDetailsInput>;
