# @repo/web

The client-facing SPA. React 19 + Vite, TanStack Router for routing and
TanStack Query + tRPC for server state. There is no SSR and no server runtime
here — `apps/server` owns everything behind the wire.

```sh
pnpm dev                          # from the repo root, starts every app
pnpm --filter @repo/web dev       # this app alone
pnpm --filter @repo/web lint
pnpm --filter @repo/web check-types
pnpm --filter @repo/web build
pnpm --filter @repo/web preview-assets  # redraws public/ — see below
```

## Stack

| Concern      | Choice                                              |
| ------------ | --------------------------------------------------- |
| Routing      | TanStack Router, file-based, `autoCodeSplitting`    |
| Server state | TanStack Query + tRPC (`@repo/api`, types only)     |
| Client state | none — URL search params, history state, `useState` |
| Forms        | TanStack Form, validated with `@repo/contract`      |
| Styling      | Tailwind CSS 4, tokens from `@repo/ui/styles.css`   |
| Components   | `@repo/ui` (Ark UI + tailwind-variants)             |
| Wording      | `@repo/i18n`                                        |
| Auth         | Better Auth through `@repo/auth/client`             |

`@repo/api` must only ever be imported with `import type`. Pulling a _value_
out of it would drag the tRPC routers — and with them `@repo/db` and the libSQL
driver — into the browser bundle. When a value is what you need — a category
list, a length limit, a schema to validate against — it is in `@repo/contract`,
which depends on nothing but zod.

## Structure

Feature-based, in the spirit of
[bulletproof-react](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md),
and mirroring the way `packages/api` splits by feature on the server.

```
public/                     # served at the root, unhashed — see below
scripts/
└── preview-assets.ts       # draws public/, by hand, output committed
src/
├── main.tsx                # entry: mounts <AppProvider><RouterProvider/></AppProvider>
├── styles.css
├── app/                    # the application shell
│   ├── components/         # chrome rendered by the shell, e.g. app-header
│   ├── festive-fall.ts     # when pixels fall over the holidays, and which ones
│   ├── festive-snowfall.ts # the screensaver's falling pixels, and the heap they make
│   ├── guest-notice.ts     # how long the guest notice stays closed, per browser
│   ├── provider.tsx        # QueryClientProvider
│   ├── router.tsx          # createRouter + the `declare module` registration
│   ├── routeTree.gen.ts    # generated — never edited by hand
│   ├── routes/             # file-based routes; thin, they only wire things up
│   └── session-expiry.ts   # a 401 anywhere sends the visitor back to sign-in
├── components/             # shared presentational parts two features both need
├── features/               # one folder per domain, named after its server feature
│   ├── auth/
│   │   ├── api/            # session, sign-in, sign-out, the way back across a redirect
│   │   └── components/
│   ├── notification/
│   │   ├── api/            # the list, the badge, the two marks, and the live stream
│   │   └── components/     # the bell and its panel, shared with /notifications
│   ├── profile/
│   │   ├── api/            # the profile itself, its avatar, and the way back to one's own
│   │   └── components/
│   ├── report/
│   │   ├── api/            # filing one, and the count and list only a moderator reads
│   │   ├── components/     # the dialog that asks why, and the moderator's list
│   │   └── format.ts       # a report's date, to the minute — a queue is read by time
│   └── sprite/
│       ├── api/            # one file per operation
│       ├── components/
│       ├── constants.ts    # the wording key of each category, sort and colour
│       ├── form.ts         # what an author fills in: schema, values, empty sprite
│       ├── random-title.ts # « fluffy-aardvark », the name a new drawing opens with
│       ├── tile-size.ts    # how big the home draws its grid — steps, default, classes
│       └── words/          # the word lists random-title reads — see its own README
├── hooks/                  # shared hooks — incl. use-back-to, the way out of a page
├── lib/                    # third-party seams only: trpc, query-client
└── utils/                  # pure helpers: document-title, favicon, format-date, preview-image, form-validation
```

Folders bulletproof-react prescribes but this app does not have yet —
`config/`, `types/`, `stores/`, `testing/` — are omitted on purpose. Add one when
there is something real to put in it.

`src/components/` is the one that has earned its place, and only just: a shared
_presentational_ component usually belongs in `@repo/ui`, where it gets a story
and a design-system home. What lives here is what cannot — the parts that know
about this app's routes and wording but not about any one feature.

- `share-menu.tsx` — the « ⋯ » a page hangs its secondary verbs off, and the two
  ways of passing an address on. It could not be in `@repo/ui`: it reads the
  app's own wording and is filled by its caller.
- `list-dialog.tsx` — the shell behind every « who / what is behind this number »
  list: who liked a sprite, what was drawn out of it, who reported it. It grew in
  `features/sprite` and was lifted when `features/report` needed it, which is
  exactly what the lint rule's message asks for rather than a second copy.

### `public/`

Four files, and the reason they are here rather than imported as assets: Vite
fingerprints an import, and these four addresses must **not** change between
deploys.

| File                   | What reads it                                    |
| ---------------------- | ------------------------------------------------ |
| `og.png`               | `og:image` — the card a shared link to `/` shows |
| `favicon.svg`          | the tab, before the header picks its colour      |
| `favicon-32.png`       | the same, for a browser that prefers a raster    |
| `apple-touch-icon.png` | an iOS home screen                               |

Slack and Facebook hold an unfurl for weeks: the `og:image` address in a card
scraped today is fetched again long after the deploy that would have renamed a
hashed file, and a hashed file that has been replaced is a 404 where the picture
was. The in-image `Caddyfile` scopes its `immutable` header to `/assets/*`, so
these fall into the SPA fallback block and are served with an ETag and
revalidated — a stable name whose bytes may change, which is exactly what they
are.

They are drawn by `scripts/preview-assets.ts` and **committed**, not built:

```sh
pnpm --filter @repo/web preview-assets
```

What the card shows is a design decision — eighteen drawings, chosen for
silhouette and colour spread — and a picture that quietly redrew itself on every
deploy is a picture nobody ever looks at. The script writes PNGs through
`@repo/png`, which is a dependency-free encoder: no `sharp`, no headless
browser, and nothing native on a droplet that pulls its images prebuilt.

The tags that name these files are split in two on purpose. The icon links and
`theme-color` sit in `index.html`, because they interpolate nothing and that is
the file a reader opens looking for them. The title, the description and the
`og:*` block are injected by `documentHead` in `vite.config.ts`, because they
come out of `@repo/i18n` and `@repo/env` at build time. `main.tsx` removes only
`title[data-boot-title]`, so everything else there survives the boot — which is
the point, since what reads it runs no JavaScript.

One tag is deliberately **not** in the document: `<link rel="canonical">`. There
is a single `index.html` behind every address here, so a canonical baked into it
would name the home page on every route and tell a search engine that every
sprite is a duplicate of it. `__root.tsx` renders it per route instead. Only
search engines read `canonical`, and search engines run the bundle; the crawlers
that do not read `og:url`, which is in the bytes — the site's own here, and the
sprite's own from `apps/server` for the addresses `deploy/caddy` sends there.

### Rules

**Dependency direction.** `app/` → `features/` → shared tier (`components/`,
`hooks/`, `lib/`, `utils/`) → `@repo/*`. Never the other way, and **one feature never imports
another**. `eslint.config.mjs` enforces all of it (plus the type-only rule on
`@repo/api`) through `no-restricted-imports`, matching on the `#/` specifiers;
the feature list is read from the tree, so a new feature is covered without
touching the config.

`app/components/` exists for exactly this reason: `app-header` reads the session
from `features/auth`, which only the shell is allowed to do. Chrome that knows
about a feature belongs to `app/`, not to a shared bucket.

**No barrel files.** There is no `features/<name>/index.ts`. Import the file:

```ts
import { useSpriteListQuery } from '#/features/sprite/api/get-sprites';
```

A barrel would make every route pull its whole feature, which defeats the
per-route code splitting.

**The `#/` alias, always.** `#/` resolves to `src/`, declared in both
`tsconfig.json` (`paths`) and `package.json` (`imports`), the same convention
`apps/server` and `packages/*` use. Relative imports are not used, not even
between siblings — lint enforces it, and the import rules above rely on it:
they match on specifier strings, which only works when there is exactly one
way to write a path.

**Routes stay thin.** A route file owns `createFileRoute`, `validateSearch`,
`beforeLoad`, `loader`, `head`, and navigation. Data fetching goes in
`features/<name>/api/`, rendering in `features/<name>/components/`.

**The feed has one face, and it is the grid.** `SpriteGrid` lays the sprites out
as drawings with a title under each — nothing else, since who made one and what
it is made of is what following it opens. The home and a profile's first tab are
the same component over two queries; there is no row-per-sprite face any more,
and no owner's controls beside a row: what an author may do to a drawing is on
the drawing's own page, where there is room to say what it costs. Three of its
four sizes are one declaration and no breakpoints, the RAM pattern:

```
grid-cols-[repeat(auto-fill,minmax(min(var(--tile),100%),1fr))]
```

`auto-fill` rather than `auto-fit`, deliberately: a search narrowed to two
sprites would have `auto-fit` collapse the empty tracks and blow those two up to
half a screen each, and a drawing eight pixels across belongs at a thumbnail's
size. The `min()` is the pattern's usual guard against a track wider than the
column it sits in.

**The size of the grid is the reader's, and lives in `?size=`.**
`features/sprite/tile-size.ts` owns the whole vocabulary — the four steps, the
default, their wording keys, and the class each one puts on the `<ul>`. It is
web-only on purpose: the server never sees this parameter, so it is _not_ in
`@repo/contract`, and the route builds its schema from the tuple here. It stays
out of `loaderDeps`, so changing the size redraws the page without refetching it.

Each grid step sets `--tile`, the floor of a track, twice — a phone has to
disagree, since at 11rem a 375px screen holds a single column. The last step is
of another kind: one sprite per row, bounded by the _height_
(`max-w-[calc(100dvh-14rem)]`), because a square given the full width of a wide
screen is taller than the screen and one per row has to mean one per screen. The
14rem is everything the drawing shares the viewport with — chrome, gutters, and
its own title line.

The document is the scroller on both, which is what lets `useInfiniteScroll`
observe its sentinel against the viewport — and it is also why snapping cannot
be expressed in the grid's own markup. `SpriteGrid` puts `data-snap="<size>"` on
`<html>` while it is mounted and marks every cell `snap-start`; the rules are in
`src/styles.css`, `proximity` for the grid steps and `mandatory` for the
one-per-row one, where a row is a screen and snapping is the point. Both feet of
the list — the retry after a failed page, the end-of-feed line — are snap
positions too, or `mandatory` would scroll them back off.

`--app-header` and `--app-toolbar` in `src/styles.css` are the measurements that
have to be shared rather than written as classes: the strip sizes itself with
them, and `scroll-padding-top` reads them so a snapped row does not come to rest
underneath it. `--app-toolbar` is one value at every width, and the rule under
the line is drawn on the very box that height is set on — `box-sizing` is
`border-box` here, so a border moved onto a wrapper adds a pixel the scroll
padding does not know about, and under `mandatory` that is a page which opens
already scrolled.

**The line above the wall is a sentence, not a toolbar.** `SpriteFeedBar` prints
how many sprites there are, under which category, in which order — « 248 sprites
· All categories · Recent » — and each of those words opens what it names.
The home is a place to wander rather than to query, so what is permanently on
screen says where the reader is, and the ways elsewhere are one click inside it.
Three consequences, each load-bearing:

- The search is asked for **over** the page rather than inside the line.
  `SpriteSearchDialog` opens above the wall, so the sentence stays whole and
  legible behind it instead of being swapped for a field; what comes back down
  into the sentence is the settled query, as one more segment, quoted, with the
  way to drop it beside it. The query reaches `?q=` **once, on validation** —
  a field writing the URL on every pause would be narrowing a feed nobody can
  see behind the backdrop, and would leave a reader who changed their mind with
  a filter they never asked for. The debounce that remains serves the
  suggestions alone. Picking a suggestion validates too, with its title — a
  search rather than a destination: the wall narrows to it, and the drawing
  itself is one more click on the wall.
- The categories open **over** the wall, not under the line, because
  `--app-toolbar` has to stay one number while the page is being read.
- « Draw a sprite » lives in `app-header`, not here: it is the action of the
  site rather than a filter of the feed, and it is offered on every page.

The count behind the first segment is `sprite.count`, its own query — keyed on
the two filters and not on the ordering, so changing sort leaves it alone. It is
prefetched by the route beside the feed, or the sentence would arrive one word
short.

**Leaving a feed for a fiche and coming back is one journey, and three things
have to survive it** — the feed, the reader's place in it, and the drawings
already loaded. None of them is stored in the same place, and none of them is a
search param.

_Which feed_ is `useBackTo` (`src/hooks/`), a `{ to, search }` pair written onto
the **history entry** the click creates and read back by `/s/$slug`. Not the
address: two readers reach the same sprite from two different feeds, so the way
out belongs to the step that opened the page and not to the page. Back and
forward then restore the right one, a shared link carries nothing of whoever
shared it, and no outside link can forge one — which is why this value needs no
`internalPath` guard, unlike `?redirect=`. It rides through the sign-in round
trip on `state: true`, since `?redirect=` comes back on a brand new entry.

_Which row_ is `getScrollRestorationKey` in `src/app/router.tsx`, keyed by
address rather than by the history entry the router keys by on its own.
« Back » is a link, so it pushes, and a pushed entry has never been scrolled;
keyed by address the feed comes back where the reader left it. A filter and a
sort are in the address, so two feeds are two keys.

_Which drawings_ is `FEED_STALE_TIME` in `src/lib/query-client`: the feed is
ranked by like count, so refetching it on the way back can reorder it — and
restoring a scroll onto a list that then rearranges itself is worse than not
restoring it. Held as long as the cache entry lives, and no longer; every write
goes through `useInvalidateSprites` regardless.

**The tRPC proxy is a module singleton, not a hook.** `#/lib/trpc` exports
`trpc` — built with `createTRPCOptionsProxy`, tRPC's documented setup for an SPA
with a single client — rather than a `useTRPC()` behind a `TRPCProvider`. There
is one browser and one `queryClient`, so the context added nothing but a
restriction: a proxy only a hook can reach is a proxy no route loader can use.
Import `trpc` anywhere, React or not.

**A query is an options factory plus a hook.** The factory is what a loader
prefetches and the hook is what a component renders, and because both come from
the same proxy they build the same key — the loader warms exactly the entry
`useQuery` is about to ask for:

```ts
export const spriteQueryOptions = (id: string) =>
  trpc.sprite.byId.queryOptions({ id });

export function useSpriteQuery(id: string) {
  return useQuery(spriteQueryOptions(id));
}
```

**Every route that reads data has a `loader`.** Without one the page is a
waterfall — chunk, then render, then fetch — and `defaultPreload: 'intent'`
only ever warms the chunk. With one, hovering the link starts the request too:

```ts
loader: ({ context: { queryClient }, params: { spriteId } }) => {
  void queryClient.prefetchQuery(spriteQueryOptions(spriteId));
},
```

`prefetch*` and not awaited, deliberately. `ensureQueryData` would block the
navigation and reject on failure, which moves pending and error out of the
component and into the router's `pendingComponent` / `errorComponent` — and the
components here already render both, down to the edit screen's own not-found
page. Prefetching keeps them where they are and still removes the wait. A route
with a search param needs `loaderDeps` for the loader to re-run when it changes.

`/s/$slug` is the one route that awaits instead, and both reasons are things a
component cannot do. Its `head` names the tab after the sprite, and a `head` is
evaluated from `loaderData` before anything renders; and an address nobody
claimed has to become the app's own 404, which means `throw notFound()` — from
the loader, since by the time the component runs the route has already been
matched. So it catches the query's rejection, turns a `NOT_FOUND` into that
throw, and re-throws everything else for the error boundary.

The `staleTime` in `#/lib/query-client` is what makes any of this count. At
TanStack Query's default of `0`, warmed data is stale the instant it lands, so
the component refetches on mount and the prefetch has bought a filled cache and
a second request. The default here outlives the gap between hovering a link and
clicking it, which is all a preload needs.

**Mutations stay hooks.** There is no options factory to lift out: each one
wraps the whole `useMutation` call, owns its cache invalidation, and takes an
`onSuccess` for whatever the caller wants to do next:

```ts
const create = useCreateSprite({ onSuccess: goToMyProfile });
```

**One link is not an `httpBatchLink`.** `#/lib/trpc` splits on `op.type`:
subscriptions take `httpSubscriptionLink`, everything else still batches over
POST. That link is built on the browser's own `EventSource`, not on `fetch`, so
there is no `fetch` option on it and no header can be set on the request at all
— the session cookie is the only credential that can travel, and
`eventSourceOptions: { withCredentials: true }` is the one thing that lets it.

**The notification stream is mounted once, in the shell.** `useNotificationStream`
is called from `app-header`, which the root route renders on every page. Every
extra call would be one more `EventSource`, against a browser that allows six
connections per origin over HTTP/1.1 — the seventh tab would have the reader's
own _queries_ queueing behind their notifications, with nothing on screen to say
so. Two rules go with it:

- **Pass a stable input.** `useSubscription` memoises its `reset` on the hash of
  the query key, which is built from the input, so a fresh object each render
  reopens the stream each render. The server's schema defaults the input, so
  there is nothing to send and `undefined` is what is passed.
- **A failed stream does not retry itself.** Everything a browser reconnects
  from — a dropped socket, a slept laptop — it has already retried by the time
  the hook sees `status: 'error'`; what reaches there is an _answer_ it will not
  retry, in practice a `429` or an ended session. The hook calls `reset()` after
  thirty seconds rather than leaving the reader to reload the page.
- **Reset on a change of reader.** The corollary of the stable input: who is
  asking is not in the query key either, so the subscription cannot notice the
  one flow that swaps readers without ever passing through « signed out » — a
  guest signing up. The connection would stay open, addressed server-side to a
  user id `transferGuestContent` has just deleted, and `UserEventBus` is silent
  about a key nobody emits to. Hence the id rather than a boolean:
  `useNotificationStream` takes `account?.id` and resets when it changes.

What arrives on the stream is not written into the cache. It could be, and it
would save a round trip — but the badge is a `count(*)` the server owns, and
hand-maintaining two derived numbers against a stream that also replays on
reconnect is how they come to disagree. `useInvalidateNotifications` says
« something changed, ask again », which is the only claim the stream can make
without duplicating the server's arithmetic.

**The session is opened by the gesture, not asked for in front of it.**
`useEnsureSession` (`features/auth/api/`) hands back the session there is, or
opens an anonymous one and hands back that. The controls that call it are the
studio's two save buttons and every way there is of casting a like — the fiche's
toggle, and the double-tap the grid and the fiche's own drawing carry — and they
are exactly the places a visitor used to be sent to `/sign-in` to qualify for
something they were always going to be allowed to do. Three things follow:

- **The page never leaves.** That is what makes this shape possible at all: an
  anonymous sign-in is one request against our own API, so an unsaved artboard
  is still there when it lands. Google is a round trip through another origin
  and would lose it, which is why `/sign-in` keeps that job and only that job —
  turning a guest into somebody who can come back on another machine.
- **No row is opened by arriving.** The call sits in the click and not in a
  `beforeLoad`, so a visitor who draws for ten minutes and closes the tab leaves
  nothing behind.
- **A session it could not read is not a session that is not there.** It reads
  `sessionQueryOptions` itself rather than through `getSession`, which answers
  `null` to a failed request — the right answer for a guard, whose worst case is
  an unnecessary sign-in page, and the wrong one here, where the worst case is a
  row. Better Auth refuses a second anonymous sign-in only over a session that
  is already anonymous, so a real account whose `get-session` blipped would be
  swapped for a guest by a click meant as a like. A read that throws is its own
  answer, and it does not lead to a sign-in.

Only the shell may call it, `features/auth` being the shell's to read. A feature
that needs it takes a `() => Promise<string | null>` prop — `SpriteSpecimen` and
`SpriteGrid` do, and the grid passes it on to every cell. The reason rather than
a boolean, because the guest limiter's refusal carries a delay the reader can
act on; it travels as the call's own answer rather than as state on the hook, so
it belongs to the press that produced it rather than to the hook several
controls share.

`useLikeVote` (`features/sprite/api/like-sprite.ts`) is what every one of those
presses actually goes through: it opens the session, and only then mutates —
the order matters, `useToggleSpriteLike` moving the number on screen the instant
the mutation starts. A control that shares a surface with another shares one of
these: the fiche opens a single vote and hands it to both the button and the
gesture, so the two agree about what is in flight and print one failure between
them. `LikeButton` is a face over that vote and owns none of it.

**A cell of the grid is liked by double-tapping it, and that is the only way it
can be.** A heart on every cell is the line `SpriteTile` is written not to add.
The cost is one thing and it is real: the cell is a stretched link, so a plain
tap is held for `DOUBLE_TAP_MS` (`features/sprite/like-gesture.ts`) to see
whether a second follows, and the navigation is then done by hand. What makes
that affordable is `defaultPreload: 'intent'` — a `Link` starts the route's
loader on `touchstart` and on hover, so the window overlaps a request that has
already left and what is deferred is the paint. Three clicks are let through
untouched, none of them being half of a double-tap: a modified or secondary one
(⌘, ctrl, ⇧, alt, the middle button — the router's own handler bails on exactly
these and lets the browser open a tab), a keyboard activation (`detail === 0`),
and one already default-prevented. What suppresses the rest is
`preventDefault()` alone: `Link` composes the caller's `onClick` before its own,
and its own bails on `defaultPrevented`.

The gesture is the whole vote in both directions — a double-tap on something
already liked takes it back, a cell having no other control to offer for that.
The burst is not symmetrical, though: it is a celebration, so it is thrown on
the way in only, and on the way out what answers is the mark leaving the corner
of the drawing. That mark is the other half of the design: it appears only on
cells the reader has acted on, it survives the animation that announced it, and
for a reader who asked for less motion it is the only answer there is, the burst
never running for them at all. The gesture is off wherever no `ensureSession` is
handed down, which is how `forks-dialog` keeps the cell it always had.

**Forms validate with the server's own schema.** TanStack Form holds the state;
the rule comes from `@repo/contract`, which is the object the tRPC procedure
validates with. The client never restates a limit — it only spares the
round-trip.

```ts
const form = useForm({
  defaultValues: defaultValues ?? EMPTY_SPRITE,
  validators: { onSubmit: zodValidator(createSpriteInput, t) },
  onSubmit: ({ value }) => onSubmit(createSpriteInput.parse(value)),
});
```

`zodValidator` and `zodErrorMap` live in `src/utils/form-validation.ts`. They
exist because schemas carry constraints and never messages: the wording is
looked up from `@repo/i18n` at validation time, so it follows a locale change.
A new field message means a new `common.*` key, not a string in the schema.

## Routes

`src/app/routes/` is scanned by `@tanstack/router-plugin`, which writes
`src/app/routeTree.gen.ts`. Both the Vite plugin (`vite.config.ts`) and the CLI
(`tsr.config.json`) are pointed at those paths and must stay in step. The dev
server regenerates on save; `pnpm --filter @repo/web generate-routes` does it by
hand.

| Path                      | File                                        |
| ------------------------- | ------------------------------------------- |
| `/`                       | `index.tsx`                                 |
| `/sign-in`                | `sign-in.tsx`                               |
| `/terms`                  | `terms.tsx`                                 |
| `/s/$slug`                | `s.$slug.tsx`                               |
| `/u/$handle`              | `u.$handle.tsx`                             |
| `/welcome`                | `_authenticated/welcome.tsx`                |
| `/sprites/new`            | `sprites.new.tsx`                           |
| `/sprites/$spriteId/edit` | `_authenticated/sprites.$spriteId.edit.tsx` |
| `/notifications`          | `_authenticated/notifications.tsx`          |
| `/stats`                  | `_authenticated/stats.tsx`                  |

`_authenticated.tsx` is a pathless layout route: everything under
`_authenticated/` inherits its guard, so a protected page never renders for a
signed-out visitor. What is under it is every page that reads a row belonging to
somebody — their drafts, their notifications, their own name. `/sprites/new` is
not one of them and is deliberately outside: see the rule below.

A sprite lives under `/s/`, and that prefix is load-bearing. The route used to
be `/$slug` at the root, where a single dynamic segment matches _every_
one-segment URL. TanStack ranks static segments above dynamic ones, so
`/sign-in` and `/terms` stayed themselves — the cost was paid the other way
round: a sprite slugged `terms` was one nobody could open, and every route added
at the root took another word out of the authors' hands, silently and for every
sprite already published. Under a prefix the two namespaces stop overlapping,
and a new top-level route is just a new route.

What that also gives back is the app's own 404: an address matching nothing is
answered by `defaultNotFoundComponent` rather than arriving at a sprite route to
be turned into one. The `notFound()` in the loader stays — it answers a slug
that is well-formed and belongs to nobody, which is a different question.

## Wording and the document title

All user-facing strings come from `@repo/i18n`. Components use the
`useTranslations()` hook so they follow a locale change; code that runs outside
React — a route's `head`, the Vite config — uses the plain `t`.

The tab title is set per route through `head`, via `pageTitle()` in
`src/utils/document-title.ts`. `index.html` is served before any script runs, so
its `<html lang>` and boot `<title>` are injected by the `htmlWording` plugin in
`vite.config.ts`; `main.tsx` removes the boot title once the router takes over.

## Environment

A single `.env` at the repo root, read through `@repo/env/web`. Only
`PUBLIC_`-prefixed variables reach the browser.

`PUBLIC_SERVER_URL` is **substituted into the bundle at build time**, not read
at run time: `vite.config.ts` injects whatever `@repo/env/server` resolved
through `define`. A build therefore belongs to one API origin and cannot be
pointed at another without being built again — which is why `apps/web/Dockerfile`
takes it as a `--build-arg` and why there is one web image per environment.
A build waved through with `SKIP_ENV_VALIDATION` and no value leaves `define`
empty; `@repo/env/web` then throws in the browser rather than shipping the wrong
address.

## Serving the build

`vite build` writes `dist/`, and whatever serves it has to answer `index.html`
for **any path with no file behind it**. The routes below live in the bundle and
nowhere on disk: `/s/<slug>` and `/u/<handle>` are the addresses the app hands
people to share, and a static server without a fallback answers 404 to everyone
who opens one rather than navigating to it.

`apps/web/Caddyfile` is that fallback — `try_files {path} /index.html` — and
ships inside the image with the files it serves.
