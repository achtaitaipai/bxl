import { describe, expect, it } from 'vitest';
import { db } from '@repo/db';
import { spriteLike, userProfile } from '@repo/db/schema';
import { eq } from 'drizzle-orm';

import { caller, sessionFor } from '#tests/helpers/caller';
import {
  createSpriteRow,
  createUser,
  TEST_AVATAR_SEED,
} from '#tests/helpers/db';

/** The profile as the database holds it, which is where the handle lives. */
async function storedProfile(userId: string) {
  const [row] = await db
    .select()
    .from(userProfile)
    .where(eq(userProfile.userId, userId))
    .limit(1);

  return row;
}

const FORM = {
  bio: '',
  links: [] as string[],
};

describe('profile.update', () => {
  it('re-derives the address from the name', async () => {
    const reader = await createUser();

    await caller(sessionFor(reader)).profile.update({
      ...FORM,
      name: 'Alice Rirette',
    });

    // The whole of the merged-field design in one assertion: one field went in,
    // two columns came out, and the second is the first folded.
    expect(await storedProfile(reader.id)).toMatchObject({
      handle: 'alice-rirette',
    });
  });

  it('reaches the renamed profile at its new address, and nothing at the old', async () => {
    const reader = await createUser();
    const before = reader.handle;

    await caller(sessionFor(reader)).profile.update({
      ...FORM,
      name: 'Château Fort',
    });

    await expect(
      caller().profile.byHandle({ handle: 'chateau-fort' }),
    ).resolves.toMatchObject({ name: 'Château Fort' });

    // Renaming moves the address rather than adding one — the cost the single
    // field was chosen with, and the thing a reader's old links pay.
    await expect(
      caller().profile.byHandle({ handle: before }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuses a name another account already folds to', async () => {
    const taken = await createUser();
    const reader = await createUser();

    await caller(sessionFor(taken)).profile.update({
      ...FORM,
      name: 'Alice Rirette',
    });

    // A different spelling of the same address, which is the point: uniqueness
    // is on the fold, so capitals and spacing are not a way around it.
    await expect(
      caller(sessionFor(reader)).profile.update({
        ...FORM,
        name: 'ALICE   rirette',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('lets an account keep its own name', async () => {
    const reader = await createUser();

    await caller(sessionFor(reader)).profile.update({
      ...FORM,
      name: 'Alice Rirette',
    });

    // The conflict check excludes the writer, or nobody could ever edit their
    // bio without renaming themselves first.
    await expect(
      caller(sessionFor(reader)).profile.update({
        ...FORM,
        name: 'Alice Rirette',
        bio: 'Dessine des tuiles.',
      }),
    ).resolves.toBeUndefined();
  });

  it('refuses a name that folds to no address at all', async () => {
    const reader = await createUser();

    await expect(
      caller(sessionFor(reader)).profile.update({ ...FORM, name: '🙂🙂' }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('rewrites the links whole rather than appending to them', async () => {
    const reader = await createUser();

    await caller(sessionFor(reader)).profile.update({
      ...FORM,
      name: 'Alice',
      links: ['https://alice.example.com', 'https://example.org/alice'],
    });
    await caller(sessionFor(reader)).profile.update({
      ...FORM,
      name: 'Alice',
      links: ['https://example.org/alice'],
    });

    // An empty array is « I removed them », not « I did not touch them » — see
    // `updateProfileInput`.
    await expect(
      caller().profile.byHandle({ handle: 'alice' }),
    ).resolves.toMatchObject({ links: ['https://example.org/alice'] });
  });
});

describe('profile.setAvatar', () => {
  it('wears one of the reader own drawings', async () => {
    const reader = await createUser();
    const own = await createSpriteRow({ authorId: reader.id });

    await caller(sessionFor(reader)).profile.setAvatar({ spriteId: own.id });

    // The pixels travel, not the id: every byline draws the face without a
    // second request. See `ProfileAvatar`.
    await expect(
      caller().profile.byHandle({ handle: reader.handle }),
    ).resolves.toMatchObject({
      avatar: { pixels: own.pixels },
      avatarSpriteId: own.id,
    });
  });

  it('wears a drawing still set aside', async () => {
    const reader = await createUser();
    const draft = await createSpriteRow({
      authorId: reader.id,
      status: 'draft',
    });

    // An avatar is worn, not published: it shows the drawing at a thumbnail's
    // size and hands nobody the address behind it.
    await expect(
      caller(sessionFor(reader)).profile.setAvatar({ spriteId: draft.id }),
    ).resolves.toBeUndefined();
  });

  it('takes it off again, back to the drawing the seed makes', async () => {
    const reader = await createUser();
    const own = await createSpriteRow({ authorId: reader.id });

    await caller(sessionFor(reader)).profile.setAvatar({ spriteId: own.id });
    await caller(sessionFor(reader)).profile.setAvatar({ spriteId: null });

    // Never faceless: the seed has been there since sign-up, and null is what
    // hands the account back to it.
    await expect(
      caller().profile.byHandle({ handle: reader.handle }),
    ).resolves.toMatchObject({
      avatar: { pixels: null, seed: TEST_AVATAR_SEED },
      avatarSpriteId: null,
    });
  });

  it('refuses a drawing the reader did not make', async () => {
    const reader = await createUser();
    const stranger = await createUser();
    const theirs = await createSpriteRow({ authorId: stranger.id });

    // The same NOT_FOUND an id naming nothing gets: telling the reader the
    // sprite exists but is not theirs is telling them it exists.
    await expect(
      caller(sessionFor(reader)).profile.setAvatar({ spriteId: theirs.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('profile.byHandle', () => {
  it('counts the published sprites and the likes', async () => {
    const reader = await createUser();
    await createSpriteRow({ authorId: reader.id });
    await createSpriteRow({ authorId: reader.id, status: 'draft' });

    const profile = await caller().profile.byHandle({
      handle: reader.handle,
    });

    // The number under a public page has to mean what the tab under it shows,
    // so the draft is in neither.
    expect(profile).toMatchObject({ spriteCount: 1, likeCount: 0 });
  });

  it('leaves a liked drawing out of the count once it is no longer published', async () => {
    const reader = await createUser();
    const author = await createUser();
    const published = await createSpriteRow({ authorId: author.id });
    const setAside = await createSpriteRow({
      authorId: author.id,
      status: 'draft',
    });

    await db.insert(spriteLike).values([
      { spriteId: published.id, userId: reader.id },
      { spriteId: setAside.id, userId: reader.id },
    ]);

    const profile = await caller().profile.byHandle({ handle: reader.handle });

    // A like outlives its sprite leaving the feed, and the « j'aime » tab shows
    // published rows only — so the number over it counts the same thing.
    expect(profile).toMatchObject({ likeCount: 1 });
  });

  it('tells the reader apart from everyone else', async () => {
    const reader = await createUser();
    await createSpriteRow({ authorId: reader.id, status: 'draft' });

    const mine = await caller(sessionFor(reader)).profile.byHandle({
      handle: reader.handle,
    });
    const theirs = await caller().profile.byHandle({ handle: reader.handle });

    expect(mine).toMatchObject({ isMe: true, draftCount: 1 });
    // Null rather than zero: the strip it feeds is private, and « none » must
    // not be spelled the same way as « none of your business ».
    expect(theirs).toMatchObject({ isMe: false, draftCount: null });
  });
});
