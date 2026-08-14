import { createEmptySprite } from '@repo/ui';
import {
  SPRITE_CATEGORIES,
  createSpriteInput,
  type CreateSpriteInput,
} from '@repo/contract/sprite';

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
 * What a form starts on when nothing is handed to it. Exported because the
 * new-sprite route builds on it: a drawing copied from another sprite is this,
 * with its `pixels` replaced.
 */
export const EMPTY_SPRITE: SpriteFormValues = {
  title: '',
  // An untouched canvas, which `spritePixels` refuses — so the drawing is a
  // required field without the form having to say so twice.
  pixels: createEmptySprite(),
  category: SPRITE_CATEGORIES[0],
};
