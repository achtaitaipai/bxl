/**
 * Reading the database the previous version left behind.
 *
 * A Laravel schema, and nothing here pretends otherwise: `sprites` holds the
 * drawing as 64 characters exactly as this one does — that encoding is the one
 * thing the two versions share, and the whole reason an import is a few hundred
 * lines rather than a rewrite — beside a `category_id` into a `categories`
 * table, a `validated` flag, and a PNG in `imageData` that nothing here reads.
 * The pixels are the drawing; the PNG was a render of it.
 *
 * Opened read-only through the same driver `@repo/db` uses, which is what keeps
 * this file from being a second SQLite dependency. It is a *second connection*,
 * though, to a file that is not `DATABASE_URL` — so nothing in `@repo/db` can
 * be borrowed here, and the client is closed by the caller.
 */
import { existsSync } from 'node:fs';
import { createClient, type Client } from '@libsql/client';

/** One row of the old `sprites` table, as far as this import is concerned. */
export type LegacySprite = {
  id: number;
  title: string;
  pixels: string;
  /** The old category's name — « Food & Drink », not a slug. */
  category: string;
  /**
   * Whether a moderator had let the drawing into the old gallery.
   *
   * The one column of the old schema that decides whether a row is carried at
   * all — see `index.ts`, which explains why an unvalidated one has nowhere to
   * land here.
   */
  validated: boolean;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Laravel writes `datetime` columns as `YYYY-MM-DD HH:MM:SS` in UTC, and that
 * space is the trap: `new Date('2025-03-11 19:03:44')` is read by Node in the
 * *local* zone, so an import run in Paris would move every drawing in the feed
 * by an hour or two. The `T` and the `Z` are what make it the instant it was.
 *
 * Null is possible — the columns are nullable over there — and answered with
 * `null` rather than with today: a row whose date is unknown is not a row
 * published this morning, and the caller decides what to do about it.
 */
/**
 * One column, as the string it is supposed to be.
 *
 * libsql types a cell as « whatever SQLite can hold », a blob included — the old
 * `sprites` table has one of those in `imageData` — so `String(cell)` is a call
 * that compiles on a value it would turn into `[object Object]`. Narrowed here
 * instead: anything that is not text reads as absent, and the caller's own
 * checks then refuse the row by name rather than importing the word « object ».
 */
function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function parseLegacyDate(value: unknown): Date | null {
  if (typeof value !== 'string' || value.length === 0) return null;

  const parsed = new Date(`${value.replace(' ', 'T')}Z`);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Opens the old file, having first checked that it is there.
 *
 * The check is the whole of this function's reason to exist: libsql creates the
 * database at a `file:` URL that names nothing, and takes no `mode=ro` to be
 * told otherwise — so a path with a typo in it opens an empty gallery, and the
 * import reports, truthfully and uselessly, that the old version held no
 * sprites. Refused here by name instead.
 */
export function openLegacyDatabase(path: string): Client {
  if (!existsSync(path)) {
    throw new Error(`There is no file at ${path}.`);
  }

  return createClient({ url: `file:${path}` });
}

/**
 * Every sprite of the old gallery, joined to the name of its category.
 *
 * Ordered by id, which is the order they were drawn in — so a run that stops
 * halfway and a run that does not read the same rows in the same order, and so
 * do two runs against the same file. Nothing downstream depends on it; it costs
 * nothing, and it makes the log diffable.
 */
export async function readLegacySprites(
  client: Client,
): Promise<LegacySprite[]> {
  const { rows } = await client.execute(
    `select s.id       as id,
            s.title    as title,
            s.pixels   as pixels,
            c.name     as category,
            s.validated as validated,
            s.created_at as created_at,
            s.updated_at as updated_at
       from sprites s
       join categories c on c.id = s.category_id
      order by s.id`,
  );

  return rows.map((row) => {
    const createdAt = parseLegacyDate(row.created_at);

    return {
      id: Number(row.id),
      title: text(row.title),
      pixels: text(row.pixels),
      category: text(row.category),
      validated: Boolean(Number(row.validated ?? 0)),
      // A row with no date at all falls back to the epoch rather than to now:
      // an inherited drawing whose date is lost belongs at the *bottom* of
      // « recent », not at the top of a feed it never appeared in.
      createdAt: createdAt ?? new Date(0),
      updatedAt: parseLegacyDate(row.updated_at) ?? createdAt ?? new Date(0),
    };
  });
}
