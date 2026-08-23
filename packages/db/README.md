# @repo/db

SQLite access through [Drizzle ORM](https://orm.drizzle.team), on the
[libSQL](https://github.com/tursodatabase/libsql-client-ts) driver. Which file it
opens comes from `DATABASE_URL` in the root `.env` (see `@repo/env`); by default
that is `data/baxel.db` inside the checkout, which is gitignored.

## Exports

| Import            | Contains                                             |
| ----------------- | ---------------------------------------------------- |
| `@repo/db`        | `db` (the Drizzle client), `pingDb`, `closeDb`, `Db` |
| `@repo/db/schema` | The tables and their inferred types                  |

```ts
import { db } from '@repo/db';
import { user } from '@repo/db/schema';

const rows = await db.select().from(user);
```

## The connection

`src/client.ts` opens one connection for the process, through `src/connect.ts` —
which is also what the migrator uses, so the two cannot drift apart on anything
a connection needs before its first statement. Two pragmas are set there rather
than inherited:

- `foreign_keys = on`, because every `on delete cascade` in the schema is
  silently a no-op without it. libSQL happens to default to on where stock
  SQLite defaults to off; a default one driver does not share is not one to rely
  on.
- `journal_mode = wal`, so a reader is not blocked by the writer. It is recorded
  in the file, so it only ever does work once.

There is no pool and no timeout to size: the database is a file this process
opens, not a server it dials.

`closeDb()` releases it, which is what lets the server exit; `apps/server` calls
it after draining requests, or after an on-boot migration finishes when shutdown
was requested. `pingDb()` is one `select 1`, for the readiness probe — the
driver itself is not exported, because a probe needs to know the database
answers, not what is answering.

## Writing

**`db.transaction` is queued, one at a time per process.** SQLite admits a
single writer, and the local driver is synchronous — so two overlapping
transactions in one process do not merely wait for each other, they deadlock:
the second blocks the thread on a lock the first can only release by resuming
on that same thread. Measured, it waits out the full busy timeout and then
fails with `SQLITE_BUSY` anyway, having frozen the server for the duration.

`src/client.ts` therefore wraps the method on the instance, so the waiting
happens in the event loop instead. Nothing is given up — the database was going
to serialise these writes regardless. It is wrapped rather than offered as a
helper beside `db` because a call site reaching for `db.transaction` directly
would leave the queue with nothing to notice.

The `timeout` in `connect()` is the other half, and only the other half: it is
libsql's busy timeout, and it is there for a **second process** — `db:seed`
against a running dev server, `db:studio`, a migration on boot. It is a client
option and not `pragma busy_timeout` because the pragma would not survive:
`transaction()` hands its connection to the transaction and the client opens a
fresh one for everything else, so a pragma run at connect time would cover
exactly one connection.

`packages/api`'s `sprite.create` test races two publishes of the same title;
remove either half and it fails.

## Local database

Nothing to start. `pnpm db:migrate` creates the file if it is not there, and
`pnpm db:seed` fills it.

The test suites run against `TEST_DATABASE_URL`, a second file — `data/baxel-test.db`
by default. Both tiers delete it and rebuild it from the committed migrations at
the start of a run, which is what the throwaway container used to do.

Both tiers also call `assertTestDatabaseUrl()` before writing. The file name must
contain a standalone `test` marker, and the path must resolve to something other
than `DATABASE_URL`'s — relative paths and `file://` spellings cannot make the
same file appear to be a different one. `:memory:` is exempt: there is nothing on
disk to protect.

Each `git worktree` gets a database of its own, because the default path is
resolved from the checkout it is in — the price being a `db:migrate` and a
`db:seed` per worktree.

## Migrations

Migrations are versioned SQL files under `drizzle/`, and they are committed.

```sh
pnpm db:generate   # schema changes -> drizzle/NNNN_*.sql
pnpm db:migrate    # apply pending migrations
pnpm db:studio     # browse the database at https://local.drizzle.studio
pnpm db:push       # prototyping only: sync the schema without a migration file
```

Those four are `drizzle-kit`, a devDependency — which is fine for a developer and
useless in a production image. `runMigrations()` is the other path, exported from
this package for the places `drizzle-kit` cannot reach:

```ts
import { runMigrations } from '@repo/db';

await runMigrations(); // or runMigrations('/some/other/drizzle')
```

It is `migrate()` from `drizzle-orm/libsql/migrator`, which records what it
applied in `__drizzle_migrations` — so it is idempotent, and against an
up-to-date database it costs one query. That is what makes it safe on every
boot. `apps/server` uses it both ways, behind `RUN_MIGRATIONS_ON_BOOT` and as a
standalone `dist/migrate.mjs`; see `apps/server/README.md`.

That bookkeeping table lives beside the application's own, SQLite having no
schemas to separate them — which is why anything that empties the database by
reading `sqlite_master` has to decide what to do with it. `packages/api`'s
`resetDb()` excludes it by name, so the migrations it just applied are not
replayed on the next run; `@repo/e2e`'s global setup drops it with everything
else, and migrates from nothing every time.

**A committed migration is append-only.** `migrate()` applies every journal
entry newer than the last one it recorded, so editing an existing `.sql` in
place — or regenerating the whole folder rather than adding an `NNNN` on top —
means a database that already ran the old file replays the new one and fails on
a table that is already there. When the baseline really is rewritten, which is
a thing to do only before anyone depends on it, every existing database has to
go:

```sh
rm -f data/baxel.db && pnpm db:migrate && pnpm db:seed
```

**A constraint added later is applied to the rows already there.**
`0002_fearless_baron_strucker.sql` is the one to learn it from: it creates
`sprite_pixels_unique`, and a database holding two sprites with the same drawing
cannot build that index — so `migrate()` fails on it, and every entry after it
in the journal stays unapplied. Nothing in the repository trips it, which is the
trap: the seed's drawings are all distinct and both test tiers rebuild from
nothing, so it is only ever a database with history in it that stops here.
Delete the duplicate rows first, or, on a dev checkout, take the file with them
using the command above.

**A rebuild of `sprite` is hand-corrected, every time.**
`0005_robust_randall.sql`, `0012_keen_miss_america.sql` and
`0014_nullable_sprite_author.sql` are the three so far, and all three needed the
same edit: drizzle-kit lists every column of the rebuilt table on both sides of
the copying `INSERT`, `color_key` included — and `color_key` is generated, which
SQLite refuses to insert into. Take it out of both lists; there is nothing to
carry over, the column being recomputed from `pixels` on the way out. What made
`0014` a rebuild rather than an `ALTER` is that it drops a NOT NULL —
`sprite.author_id` is nullable now, for the drawings inherited from the previous
version of this site —
and SQLite has no way to do that in place.

The rebuild is safe to run against a database with rows in it, which is not
obvious: `DROP TABLE sprite` with foreign keys on would fire every
`on delete cascade` pointing at it, taking the likes, the notifications and the
reports with it. It does not, because neither migrator has them on —
`runMigrations()` goes through libsql's `client.migrate()`, which wraps the whole
batch in `PRAGMA foreign_keys=off`, and `drizzle-kit migrate` runs the
`PRAGMA foreign_keys=OFF` the generated file opens with. The child rows keep
pointing at ids the rebuild preserves, and `pragma foreign_key_check` is what
says so afterwards.

**`sprite` can no longer take a table constraint at all.** SQLite has no
`alter table … add constraint`, so drizzle-kit answers a new `check()` — or a
new composite unique — by recreating the table: it writes `__new_sprite`,
copies the rows over with `insert into __new_sprite(…) select … from sprite`,
drops the old one and renames. That column list holds every column, `color_key`
included, and `color_key` is generated — SQLite refuses to insert into one, so
the migration dies on its second statement. This is why `sprite.status` and
`sprite.license` carry no CHECK where `sprite.category` does. Read the generated `.sql` before
committing it: a `__new_sprite` in a migration touching this table is the sign.
Column-level constraints and indexes, partial ones included, are unaffected —
they are plain `alter table … add column` and `create index`.

`MIGRATIONS_FOLDER` defaults to `drizzle/` next to this source, which is right
everywhere the workspace is consumed as source. It is wrong inside
`apps/server`'s bundle, where tsdown has inlined this package and the path would
resolve beside `dist/` — `DRIZZLE_MIGRATIONS_DIR` overrides it, and the image
sets it.

## Seeding

```sh
pnpm db:seed       # demo accounts + demo sprites and their likes; safe to re-run
```

The script itself lives in `@repo/seed`, not here: it creates its accounts
through Better Auth, and `@repo/db` cannot import `@repo/auth` without a cycle.
The accounts it writes cannot be signed into — see `packages/seed/README.md`.

## Adding a table

Create a file under `src/schema/`, then re-export it from `src/schema/index.ts`.
`drizzle.config.ts` points at the folder, so nothing else needs registering.
Then `pnpm db:generate && pnpm db:migrate`.

`src/schema/auth.ts` is the exception: it is generated by the Better Auth CLI and
overwritten by `pnpm auth:generate`. Change the config in `@repo/auth` instead of
editing it.

Three things SQLite does not give you, and what `src/schema/sprite.ts` does instead:

### Timestamps

`integer({ mode: 'timestamp_ms' })`, never `mode: 'timestamp'` — whose unit is
the second, which would put every row written within the same second at the same
point in the feed and break the keyset cursor built from it. Default it with
`(cast(unixepoch('subsecond') * 1000 as integer))`, the same expression the
Better Auth CLI generates into `auth.ts`. The stored value is an epoch, so no
machine has a zone to read it in differently.

### Enums

There is no enum type. `text({ enum: [...] })` narrows the TypeScript type and
nothing else — the database would take any string — so pair it with a `check()`
built from the same tuple. Build that constraint with `sql.raw`: an interpolation
becomes a bound parameter, and a `?` compiled into a table definition is a
constraint that can never be true.

### Ids that have to be asked « what came after this one »

`notification.id` is an `integer().primaryKey({ autoIncrement: true })`, and the
only id in this schema that is not a uuid. It is the cursor of the live stream:
a reconnecting browser hands back the last id it received and the server answers
with what came after it — a question a v4 uuid cannot be asked, and one
`created_at` cannot answer either, since two rows written in the same
millisecond would have the comparison skip one or repeat it.

`autoIncrement` is not cosmetic there. Without the keyword SQLite reuses the
rowid of the highest row once it is deleted, and these rows _are_ deleted, in
cascade with the sprite they are about — a new notification born under an id
already served would never reach the one reader holding a cursor past it, and
nothing would say so.

The same column then does the list's keyset pagination on its own, which is why
`features/notification` needs none of the composed-cursor machinery the sprite
feed carries.

### Generated ids

No `gen_random_uuid()` to call, so whoever inserts the row mints the id:
`text().$defaultFn(() => crypto.randomUUID())`. Where the id has to be matched
back to something after a bulk insert, mint it in the caller instead — SQLite
does not promise that `RETURNING` follows the order of the `VALUES` list.

And one thing it does give you, which is easy to miss:

### Derived columns

A column that is a function of another one — `sprite.color_key`, the rank
« by colour » orders by, read off `pixels` — belongs to SQLite rather than to
the service that writes the row: `generatedAlwaysAs(expr, { mode: 'virtual' })`.
Nothing can then leave a stale value behind when the drawing it is derived from
is edited, and there is no second write to forget.

Three things go with it. `mode: 'virtual'`, because `ALTER TABLE` takes a
virtual generated column and refuses a stored one — a `stored` column means
rebuilding the table by hand. The expression is `sql.raw` for the reason the
`check()` above is. And a virtual column is still indexable: the index holds the
computed values, so a sort that reads one walks it rather than scanning.

It is also the one kind of column an existing database takes for free — the
`ALTER TABLE` is instant and there is no row to backfill, which is the opposite
of the trap under **Migrations** above.
