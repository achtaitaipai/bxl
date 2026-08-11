import { db } from '@repo/db';
import { joke } from '@repo/db/schema';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { caller, sessionFor } from '#tests/helpers/caller';
import { createJokeRow, createUser } from '#tests/helpers/db';

const EDIT = {
  title: 'Un titre modifié',
  content: 'Un contenu modifié, chute comprise.',
  category: 'absurde',
} as const;

describe('joke ownership', () => {
  it('loads the edit form for the owner', async () => {
    const owner = await createUser();
    const target = await createJokeRow({ authorId: owner.id });

    await expect(
      caller(sessionFor(owner)).joke.byId({ id: target.id }),
    ).resolves.toMatchObject({ id: target.id, title: target.title });
  });

  it('reads a foreign joke as not found', async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const target = await createJokeRow({ authorId: owner.id });

    await expect(
      caller(sessionFor(stranger)).joke.byId({ id: target.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('leaves the row untouched when a stranger tries to update it', async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const target = await createJokeRow({ authorId: owner.id });

    await expect(
      caller(sessionFor(stranger)).joke.update({ id: target.id, ...EDIT }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    const [row] = await db.select().from(joke).where(eq(joke.id, target.id));
    expect(row?.title).toBe(target.title);
  });

  it('leaves the row in place when a stranger tries to delete it', async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const target = await createJokeRow({ authorId: owner.id });

    await expect(
      caller(sessionFor(stranger)).joke.remove({ id: target.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    const rows = await db.select().from(joke).where(eq(joke.id, target.id));
    expect(rows).toHaveLength(1);
  });

  it('lets the owner update and delete', async () => {
    const owner = await createUser();
    const as = caller(sessionFor(owner));
    const target = await createJokeRow({ authorId: owner.id });

    await as.joke.update({ id: target.id, ...EDIT });
    await expect(as.joke.byId({ id: target.id })).resolves.toMatchObject(EDIT);

    await as.joke.remove({ id: target.id });
    expect(await db.select().from(joke).where(eq(joke.id, target.id))).toEqual(
      [],
    );
  });

  it('stamps a created joke with the caller id', async () => {
    const author = await createUser();

    const { id } = await caller(sessionFor(author)).joke.create({
      title: 'Le pull pressé',
      content: "Il était vraiment très pressé, d'où les plis.",
      category: 'jeu-de-mots',
    });

    const [row] = await db.select().from(joke).where(eq(joke.id, id));
    expect(row?.authorId).toBe(author.id);
    // The counter starts where the feed expects it to.
    expect(row?.likeCount).toBe(0);
  });
});
