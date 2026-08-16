import { en } from '#locales/en';

export const LOCALES = ['en'] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';

/**
 * The reference locale, with its messages kept as literal types — that is what
 * lets `t()` derive both the key union and the `{{param}}` names.
 */
export type Messages = typeof en;

/** Every key of the app, read off the reference locale. */
export type TranslationKey = keyof Messages;

/**
 * A complete locale. `satisfies` below makes the compiler reject a new locale
 * that leaves a key untranslated, so `t()` never has to fall back at runtime.
 */
export type Dictionary = Record<TranslationKey, string>;

export const TRANSLATIONS = {
  en,
} satisfies Record<Locale, Dictionary>;
