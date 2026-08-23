# `@repo/import`

Carries the sprites of the previous version of this site into this database.

A one-off, run by somebody at a terminal with the old SQLite file in front of
them:

```sh
pnpm db:import ~/Downloads/database.sqlite --dry-run   # report, write nothing
pnpm db:import ~/Downloads/database.sqlite             # write
```

This package exports nothing — like `@repo/seed`, it exists only to own a `tsx`
entry point. It is a `pnpm --filter` script rather than a turbo task for the same
reason `pnpm moderator` is: it takes a path, nothing depends on its having run,
and there is no graph to place it in.

**It carries drawings, and only drawings.** No account, no like, no category
table: the old gallery's seven categories are mapped onto this one's vocabulary
by name, and everything else it held is left where it is. The sprites arrive
published, under this site's licence, dated the day they were actually drawn.

## The drawings arrive with no author

The old gallery was drawn under a single shared account. Carrying that account
over would have been inventing an author rather than recording one, so
`sprite.author_id` is nullable and these rows are written with `null` in it —
the honest shape: the drawing is here, the person who made it is not on file.

What follows from that is decided upstream rather than here, and it is worth
knowing before reading the script:

| Where                     | What an authorless sprite does                                                                                       |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `@repo/db`                | `sprite.author_id` is nullable, still `on delete cascade` for the rows that have one                                 |
| `@repo/api` reads         | every author join is `left`; `readableSprites` asks `user.banned_at is null`, which an absent row answers on its own |
| `@repo/api` notifications | a like and a fork both land, and tell nobody — there is no bell to reach                                             |
| `apps/web`                | `author: null`, and the byline reads `sprite.card.bylineUnknown` rather than a name                                  |
| moderation                | unchanged: `sprite.banned_at` is the drawing's own, and it is the only ban that can reach one of these               |

An authorless sprite therefore has no owner, which is the one thing it costs:
nobody can edit it, delete it or retitle it through the app. A moderator can ban
it, and `pnpm db:studio` can do the rest.

## What it skips, and why

The run reports a count for each. None of them fired on the dump this was written
against; they are there because a second dump is a different file.

| Skipped           | Why it cannot be carried                                                                                                                                         |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unvalidated`     | a drawing the old gallery never let out. It cannot arrive as a draft: a draft is published by its author, and this row has none                                  |
| `unknownCategory` | a category name `src/mapping.ts` does not map. Add it there rather than guessing at the fold                                                                     |
| `malformedPixels` | not 64 characters of `[-0-9]` — checked with `spritePixels`, the very schema the form validates against                                                          |
| `alreadyHere`     | this gallery already publishes that exact drawing, `sprite_pixels_unique` holding one of each. Which is also what makes a second run a no-op rather than a crash |

Titles are the one thing rewritten on the way in. The old field had no cap; this
one's is `TITLE_MAX_LENGTH`, so a title past it is cut at the last word boundary
inside the cap. Short titles are left alone — « WC » padded to three characters
would be this script inventing a letter, and there is no author here to ask.

## Layout

| File             | Holds                                                                   |
| ---------------- | ----------------------------------------------------------------------- |
| `src/index.ts`   | the run: read, map, skip, write — one transaction                       |
| `src/legacy.ts`  | the old schema, and the two things it stores differently (dates, blobs) |
| `src/mapping.ts` | the three rules — categories by name, titles by length, slugs by `fold` |

`src/mapping.ts` restates `slugify` from `@repo/api` rather than importing it:
that package's public entry is type-only by design, and its sprite service is not
in the exports map. What is genuinely shared is the half that matters — `fold`,
from `@repo/contract/slug`, which is the alphabet both spellings of the rule
agree on.

## Running it against production

There is no `NODE_ENV` guard, unlike `@repo/seed`. The seed's guard is about what
it inserts — accounts nobody owns, into a feed real readers are scrolling — and
this inserts the opposite: the drawings those readers came for. Production is
where it is meant to run, once.

The image bundles `@repo/*` into `apps/server`, and this package is not among
what it bundles: run it from a checkout, against `DATABASE_URL`. Take a copy of
the database file first — the write is one transaction and either lands whole or
not at all, but « not at all » is not the same as « undone ».
