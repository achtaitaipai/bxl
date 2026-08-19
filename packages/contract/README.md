# @repo/contract

The input contract of the app: what a valid sprite is, how long a title may be,
which categories exist, how short a password may not be. Zod schemas plus the
constants they are built from.

`zod` is the only dependency, and there is no import of `@repo/db`, `@repo/api`
or anything Node-only — that is the whole point. Like `@repo/i18n`, this package
is a leaf: it may be imported from anywhere, browser included, and it drags
nothing behind it. `@repo/db` builds the category column's check constraint
from that tuple,
`@repo/api` feeds the schemas to its tRPC procedures, and `apps/web` validates
its forms with the same objects, so a limit exists exactly once.

## Exports

One subpath per feature, matching the way `packages/api` and
`apps/web/src/features` split. There is no root export: importing
`@repo/contract/sprite` must not pull the auth schemas into the bundle.

| Import                        | Contains                                                                                             |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- |
| `@repo/contract/sprite`       | `SPRITE_CATEGORIES`, the title and slug limits, the pixel format, `SPRITE_PAGE_SIZE`, the zod inputs |
| `@repo/contract/auth`         | `MIN_PASSWORD_LENGTH`, `signInInput`, `signUpInput`                                                  |
| `@repo/contract/notification` | `NOTIFICATION_TYPES`, `NOTIFICATION_PAGE_SIZE`, the zod inputs including the stream's                |

```ts
import { createSpriteInput, TITLE_MAX_LENGTH } from '@repo/contract/sprite';

// Server — the authority.
protectedProcedure.input(createSpriteInput).mutation(/* … */);

// Browser — the same object, one round-trip earlier.
const result = createSpriteInput.safeParse(values);
```

## No wording here

Schemas carry constraints, never messages. The active locale is switchable at
runtime (`setLocale` in `@repo/i18n`), so a translated string baked in at module
evaluation would freeze on the locale that happened to be active at import time.

Zod emits its default issues; the consumer translates them. `apps/web` does it
in `src/utils/form-validation.ts`, with zod's per-parse error map:

```ts
createSpriteInput.safeParse(value, { error: zodErrorMap(t) });
```

## One schema that is not only the browser's

`onNewNotificationInput` names a `lastEventId` nobody writes by hand. tRPC merges
the resumption cursor of an SSE stream _into the input object_ before it is
validated — from the `Last-Event-ID` header a browser resends on its own, and
from a `?lastEventId=` the client adds on the reconnects it initiates. `z.object`
strips what it does not name, so a schema without that field drops the cursor in
silence and every reconnect replays nothing. It is coerced because it arrives as
a string over both paths, and defaulted because the first connection sends no
input at all.

## Adding a feature

Add `src/<feature>.ts` and its entry in the `exports` map of `package.json`.
Keep it to constants, zod schemas and their inferred types — a helper that needs
anything beyond zod belongs in the package that owns the behaviour.

`turbo gen feature` does both, along with the tRPC router and service that go
with them — see the Generators section of the root `AGENTS.md`.
