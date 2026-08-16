# @repo/i18n

Every user-facing string of the monorepo, in one place, behind a typed `t()`.

No runtime dependency, no provider to mount: the active locale lives in a
module-level store, so the same function works in a React component and in a
plain event handler alike. One locale per process is a browser notion, though —
see [Locale on the server](#locale-on-the-server) for the other side.

## Exports

| Import             | Use in     | Contains                                                                                                                             |
| ------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `@repo/i18n`       | Anywhere   | `t`, `createTranslator`, `resolveLocale`, `getLocale`, `setLocale`, `subscribeToLocale`, `LOCALES`, `DEFAULT_LOCALE`, `TRANSLATIONS` |
| `@repo/i18n/react` | Components | `useTranslations()`                                                                                                                  |

```tsx
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';

// Plain function — current locale, no React involved.
button.setAttribute('aria-label', t('sprite.like.add'));

// Hook — same `t`, but the component re-renders when the locale changes.
function Title() {
  const { t } = useTranslations();
  return <h1>{t('home.title')}</h1>;
}
```

## Wording

All of it lives in [`src/locales/en.ts`](src/locales/en.ts), as a flat map of
dotted keys (`sprite.form.title`, `auth.signIn.submit`). Flat because a key is then
a single greppable string that can be passed around; `as const` because the
literal types are what the type-checking below is built on.

Placeholders use `{{name}}` and become **required arguments**:

```ts
t('common.minLength', { count: 8 }); // « At least 8 characters. »
t('common.minLength'); // ✗ compile error: missing params
t('home.title', { count: 8 }); // ✗ compile error: no placeholder here
t('nope'); // ✗ compile error: unknown key
```

Keys can be built dynamically as long as they stay a union of known keys —
``t(`sprite.category.${category}`)`` type-checks, and adding a category to the
database without adding its label fails the build.

## Adding a key

`turbo gen translation-key --args <key> "<wording>"` drops the key into every
locale, next to the keys that already share its prefix — which is what keeps
`en.ts` grouped by screen instead of drifting into an alphabetical pile.

## Adding a locale

1. Create `src/locales/<code>.ts` exporting a dictionary.
2. Add the code to `LOCALES` in `src/translations.ts` and register the
   dictionary in `TRANSLATIONS`.

`TRANSLATIONS satisfies Record<Locale, Dictionary>` requires every key to be
translated, so a half-finished locale fails the type-check instead of falling
back silently at runtime.

## Locale on the server

`setLocale()` mutates a single process-wide value — correct in the browser,
wrong for a server answering several languages at once. There, build a
request-scoped translator instead:

```ts
const t = createTranslator(localeFromRequest);
```

`resolveLocale()` is the other half: it reads an `Accept-Language` header and
narrows it to a locale this package actually ships, honouring `q=` weights and
matching `en-GB` to `en`. An absent, unreadable or unmatched header yields
`DEFAULT_LOCALE` rather than an error — the header is a preference, not a
demand.

That is exactly what `apps/server` does on every tRPC request, so `@repo/api`
never touches the global store: the translator is on the context as `ctx.t`, and
services take it as an argument.

```ts
const locale = resolveLocale(headers.get('accept-language'));
return createTRPCContext({ headers, session, locale });
```
