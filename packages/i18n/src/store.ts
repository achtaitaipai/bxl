import { DEFAULT_LOCALE, type Locale } from '#translations';

/**
 * The active locale, held in a module-level store rather than a React context:
 * `t()` has to work in plain functions too — event handlers, tRPC services,
 * anything outside a component tree.
 *
 * A single mutable locale per process is the right model for the browser. On a
 * server handling several languages at once, do not touch it: build a
 * request-scoped translator with `createTranslator(locale)` instead.
 */
let currentLocale: Locale = DEFAULT_LOCALE;

const listeners = new Set<() => void>();

export function getLocale(): Locale {
  return currentLocale;
}

export function setLocale(locale: Locale): void {
  if (locale === currentLocale) return;

  currentLocale = locale;
  for (const listener of listeners) listener();
}

/** Subscribes to locale changes; returns the unsubscribe function. */
export function subscribeToLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
