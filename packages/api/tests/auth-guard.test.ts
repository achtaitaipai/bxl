import { describe, expect, it } from 'vitest';
import { caller } from '#tests/helpers/caller';

const SOME_UUID = '00000000-0000-4000-8000-000000000000';

const JOKE = {
  title: 'Un titre',
  content: 'Un contenu, chute comprise.',
  category: 'autre',
} as const;

// Valid input throughout: `protectedProcedure` is applied before `.input()`, so
// UNAUTHORIZED would win over BAD_REQUEST anyway — and a test should not depend
// on that ordering to pass.
const PROTECTED = [
  ['joke.mine', () => caller().joke.mine({ limit: 10 })],
  ['joke.byId', () => caller().joke.byId({ id: SOME_UUID })],
  ['joke.create', () => caller().joke.create(JOKE)],
  ['joke.update', () => caller().joke.update({ id: SOME_UUID, ...JOKE })],
  ['joke.remove', () => caller().joke.remove({ id: SOME_UUID })],
  ['joke.like', () => caller().joke.like({ id: SOME_UUID })],
  ['joke.unlike', () => caller().joke.unlike({ id: SOME_UUID })],
] as const;

describe('protectedProcedure', () => {
  it.each(PROTECTED)(
    'turns away a signed-out caller on %s',
    async (_, call) => {
      await expect(call()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    },
  );
});

describe('publicProcedure', () => {
  it('serves the feed signed out', async () => {
    await expect(caller().joke.list({ limit: 10 })).resolves.toMatchObject({
      items: [],
    });
  });
});
