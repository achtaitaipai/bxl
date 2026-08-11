# @repo/contract

The input contract of the app: what a valid joke is, how long a title may be,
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
`@repo/contract/joke` must not pull the auth schemas into the bundle.

| Import                | Contains                                                                      |
| --------------------- | ----------------------------------------------------------------------------- |
| `@repo/contract/joke` | `JOKE_CATEGORIES`, the title/content limits, `JOKE_PAGE_SIZE`, the zod inputs |
| `@repo/contract/auth` | `MIN_PASSWORD_LENGTH`, `signInInput`, `signUpInput`                           |

```ts
import { createJokeInput, TITLE_MAX_LENGTH } from '@repo/contract/joke';

// Server — the authority.
protectedProcedure.input(createJokeInput).mutation(/* … */);

// Browser — the same object, one round-trip earlier.
const result = createJokeInput.safeParse(values);
```

## No wording here

Schemas carry constraints, never messages. The active locale is switchable at
runtime (`setLocale` in `@repo/i18n`), so a French string baked in at module
evaluation would freeze on the locale that happened to be active at import time.

Zod emits its default issues; the consumer translates them. `apps/web` does it
in `src/utils/form-validation.ts`, with zod's per-parse error map:

```ts
createJokeInput.safeParse(value, { error: zodErrorMap(t) });
```

## Adding a feature

Add `src/<feature>.ts` and its entry in the `exports` map of `package.json`.
Keep it to constants, zod schemas and their inferred types — a helper that needs
anything beyond zod belongs in the package that owns the behaviour.

`turbo gen feature` does both, along with the tRPC router and service that go
with them — see the Generators section of the root `AGENTS.md`.
