import { describe, expect, it } from 'vitest';
import { caller } from '#tests/helpers/caller';
import { TEST_PIXELS } from '#tests/helpers/db';

const SOME_UUID = '00000000-0000-4000-8000-000000000000';

const SPRITE = {
  title: 'Un titre',
  pixels: TEST_PIXELS,
  category: 'objects',
} as const;

// Valid input throughout: `protectedProcedure` is applied before `.input()`, so
// UNAUTHORIZED would win over BAD_REQUEST anyway — and a test should not depend
// on that ordering to pass.
// The same, for the one profile write there is: valid input, so the guard is
// what answers rather than the schema.
const PROFILE = {
  name: 'Ada',
  bio: '',
  links: [] as string[],
};

const PROTECTED = [
  // A notification belongs to exactly one person, so none of these has a
  // signed-out reading — the stream included, which is the one that has to be
  // turned away *before* it becomes a connection nobody closes.
  ['notification.list', () => caller().notification.list({ limit: 10 })],
  ['notification.unopened', () => caller().notification.unopened()],
  ['notification.markOpened', () => caller().notification.markOpened()],
  ['notification.markRead', () => caller().notification.markRead({ id: 1 })],
  ['notification.onNew', () => caller().notification.onNew({})],
  ['profile.update', () => caller().profile.update(PROFILE)],
  [
    'profile.setAvatar',
    () => caller().profile.setAvatar({ spriteId: SOME_UUID }),
  ],
  ['sprite.byId', () => caller().sprite.byId({ id: SOME_UUID })],
  ['sprite.create', () => caller().sprite.create(SPRITE)],
  ['sprite.update', () => caller().sprite.update({ id: SOME_UUID, ...SPRITE })],
  ['sprite.publish', () => caller().sprite.publish({ id: SOME_UUID })],
  ['sprite.remove', () => caller().sprite.remove({ id: SOME_UUID })],
  ['sprite.like', () => caller().sprite.like({ id: SOME_UUID })],
  ['sprite.unlike', () => caller().sprite.unlike({ id: SOME_UUID })],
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
    await expect(caller().sprite.list({ limit: 10 })).resolves.toMatchObject({
      items: [],
    });
  });

  // The line above that feed says how long it is before anyone has signed in,
  // so the number is as public as the rows it counts.
  it('counts the feed signed out', async () => {
    await expect(caller().sprite.count({})).resolves.toEqual({ total: 0 });
  });
});
