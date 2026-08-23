import { TRPCError } from '@trpc/server';
import { and, eq, lt, or } from 'drizzle-orm';
import type { SQLWrapper } from 'drizzle-orm';

/**
 * Keyset pagination, as every list in this package does it.
 *
 * Lifted out of `features/sprite/service.ts`, which grew all of it and is still
 * its heaviest caller — the feed's four sorts, the likers of a sprite, and what
 * was drawn out of one. `features/report` paginates two more lists over rows of
 * yet another shape, and everything except naming the columns is the same code.
 *
 * The rule the whole file exists to keep: **a cursor carries the whole ordering
 * key of the row it was cut from**, one field per column. None of the columns
 * anything here orders by is unique on its own, and a key that ties lets a page
 * cut through the middle of a tie and lose a row.
 */

// One `|` between fields. Values that may contain it — a report's message is
// never one, but a title could be — are only ever the *last* field, which
// `decodeCursor` gives the remainder to.
const CURSOR_SEPARATOR = '|';

/**
 * One column of an ordering key, as the *reading* half of pagination sees it:
 * the WHERE clause of the next page compares `column` against what `decode`
 * read back out of the cursor it was handed.
 *
 * Split from the half below because the lists that share this file paginate
 * over rows of entirely different shapes, and everything except cutting the
 * cursor is the same code.
 */
export type CursorKey = {
  /** What the list is ordered by, and what the next page's WHERE compares. */
  column: SQLWrapper;
  /** The cursor's value, on its way back out. `undefined` when it is not one. */
  decode: (raw: string) => unknown;
};

/**
 * …plus the direction that cuts a cursor from the last row of a page.
 *
 * A sort is nothing but a list of these: the ORDER BY reads their `column`, the
 * cursor is their `encode` joined, and the WHERE clause of the next page is
 * their `decode` compared back against the same columns.
 *
 * Generic in the row, with no default: the row a field reads is the caller's,
 * and a default here would silently bind every list to whichever one this file
 * happened to name.
 */
export type CursorField<Row> = CursorKey & {
  /** The row's value, on its way into the cursor. */
  encode: (row: Row) => string;
};

export function encodeCursor<Row>(row: Row, fields: CursorField<Row>[]) {
  return fields.map((field) => field.encode(row)).join(CURSOR_SEPARATOR);
}

/**
 * The cursor back into values, or a refusal.
 *
 * Takes the sentence rather than a key, so the caller's own `t` picks it — each
 * list names the thing it could not paginate, and `t` checks at the call site
 * that the key it used takes no placeholder.
 */
export function decodeCursor(
  cursor: string,
  fields: CursorKey[],
  message: string,
) {
  const parts = cursor.split(CURSOR_SEPARATOR);
  const values = fields.map((field, index) =>
    field.decode(
      // Split from the left, one part per field: the last takes the remainder,
      // so a stray separator inside it cannot silently truncate the value.
      index === fields.length - 1
        ? parts.slice(index).join(CURSOR_SEPARATOR)
        : (parts[index] ?? ''),
    ),
  );

  // Every field is checked against what the WHERE clause will do with it, not
  // merely for being present. SQLite compares whatever it is handed and rejects
  // nothing, so a cursor of the wrong shape would not fail — it would silently
  // match a different page. This is the only place that shape is enforced.
  if (values.some((value) => value === undefined)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message });
  }

  return values;
}

/**
 * « Strictly after the cursor », lexicographically over the ordering key: the
 * first column that differs decides, and every column before it has to match.
 *
 * One branch per field, which is what makes a two-column key and a
 * three-column one the same code.
 */
export function afterCursor(fields: CursorKey[], values: unknown[]) {
  return or(
    ...fields.map((field, index) =>
      and(
        ...fields
          .slice(0, index)
          .map((previous, position) => eq(previous.column, values[position])),
        lt(field.column, values[index]),
      ),
    ),
  );
}
