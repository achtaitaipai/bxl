import { getSpritePreview, renderSpritePreview } from '@repo/api';
import { PIXEL_LENGTH } from '@repo/contract/sprite';
import { createTranslator, DEFAULT_LOCALE } from '@repo/i18n';
import { TRPCError } from '@trpc/server';
import { describe, expect, it } from 'vitest';
import { createSpriteRow, createUser } from '#tests/helpers/db';

/*
 * The link preview reads without a session, always — an unfurler has no cookie
 * and is nobody's author. These are the tests that say so: everything a sprite's
 * own address hides from a stranger, the card hides too.
 *
 * `apps/server` is what wraps this in a document and a PNG; what may be seen is
 * decided here.
 */

const t = createTranslator(DEFAULT_LOCALE);

const preview = (slug: string) => getSpritePreview({ slug, t });

/** The PNG signature, so « it is an image » is checked against the format
 * rather than against a length nobody can read. */
const PNG_MAGIC = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

describe('the link preview of a sprite', () => {
  it('gives a published drawing its title, its byline and its pixels', async () => {
    const author = await createUser();
    const published = await createSpriteRow({
      authorId: author.id,
      title: 'Petit fantôme',
      slug: 'petit-fantome',
    });

    const card = await preview('petit-fantome');

    expect(card.title).toBe('Petit fantôme');
    expect(card.authorName).toBe(author.name);
    expect(card.pixels).toBe(published.pixels);
  });

  it('has no byline for a drawing the gallery inherited', async () => {
    await createSpriteRow({ authorId: null, slug: 'inherited-one' });

    const card = await preview('inherited-one');

    // Null rather than a name reading « unknown »: an absent author is an
    // absent byline, and the document falls back to the site's own line.
    expect(card.authorName).toBeNull();
  });

  it('refuses a draft, whoever is asking', async () => {
    const author = await createUser();
    await createSpriteRow({
      authorId: author.id,
      slug: 'still-a-draft',
      status: 'draft',
    });

    // The author may open this address in a browser; an unfurler carries no
    // session and so is never the author. That is the whole safety argument,
    // and it is worth a test rather than a comment.
    await expect(preview('still-a-draft')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('refuses a banned drawing', async () => {
    const author = await createUser();
    await createSpriteRow({
      authorId: author.id,
      slug: 'taken-down',
      bannedAt: new Date(),
    });

    await expect(preview('taken-down')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('refuses a drawing whose author has been closed', async () => {
    const author = await createUser({ bannedAt: new Date() });
    await createSpriteRow({ authorId: author.id, slug: 'by-a-closed-account' });

    await expect(preview('by-a-closed-account')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('refuses an address that names nothing', async () => {
    // The same answer as a draft and as a banned drawing, deliberately: telling
    // the three apart is the leak this read is written to avoid. A `TRPCError`
    // rather than any rejection, because that is what carries the code the
    // transport turns into a 404.
    await expect(preview('never-existed')).rejects.toBeInstanceOf(TRPCError);
    await expect(preview('never-existed')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});

describe('the picture behind it', () => {
  it('is a PNG, drawn from the sixty-four characters and nothing else', async () => {
    const author = await createUser();
    await createSpriteRow({ authorId: author.id, slug: 'drawn-once' });

    const card = await preview('drawn-once');
    const png = renderSpritePreview(card.pixels);

    expect(card.pixels).toHaveLength(PIXEL_LENGTH);
    expect(png.subarray(0, PNG_MAGIC.length)).toEqual(PNG_MAGIC);

    // Deterministic, which is what lets the route hand out an ETag computed
    // from the drawing rather than from a timestamp. A renderer that reached
    // for the clock — or for a random seed — would break that quietly.
    expect(renderSpritePreview(card.pixels)).toEqual(png);
  });

  it('draws a sprite that is entirely transparent without failing', () => {
    // Nothing published can be blank — the schema refuses it — but the renderer
    // is handed whatever the column holds, and a row written before that rule
    // existed should render empty rather than throw on a request.
    const png = renderSpritePreview('-'.repeat(PIXEL_LENGTH));

    expect(png.subarray(0, PNG_MAGIC.length)).toEqual(PNG_MAGIC);
  });
});
