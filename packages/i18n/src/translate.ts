import { getLocale } from '#store';
import {
  TRANSLATIONS,
  type Locale,
  type Messages,
  type TranslationKey,
} from '#translations';

/**
 * The `{{name}}` placeholders of a message, as a union of their names — read
 * from the literal type of the message itself.
 */
type PlaceholderNames<Message extends string> =
  Message extends `${string}{{${infer Name}}}${infer Rest}`
    ? Name | PlaceholderNames<Rest>
    : never;

/**
 * The parameters argument, present only when the message has placeholders. A
 * key without any takes no second argument at all, and a key with some cannot
 * be called without them.
 */
type ParamsArgs<Key extends TranslationKey> = [
  PlaceholderNames<Messages[Key]>,
] extends [never]
  ? []
  : [params: Record<PlaceholderNames<Messages[Key]>, string | number>];

export type TranslateFn = <Key extends TranslationKey>(
  key: Key,
  ...args: ParamsArgs<Key>
) => string;

type AnyParams = Record<string, string | number>;

const PLACEHOLDER_PATTERN = /\{\{(\w+)\}\}/g;

function interpolate(message: string, params: AnyParams | undefined): string {
  if (!params) return message;

  // An unknown placeholder is left in place rather than blanked out: it shows
  // up in the UI instead of silently disappearing.
  return message.replace(PLACEHOLDER_PATTERN, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

function translate(
  locale: Locale,
  key: TranslationKey,
  params: AnyParams | undefined,
): string {
  return interpolate(TRANSLATIONS[locale][key], params);
}

/**
 * A translator bound to one locale, independent of the global one. Use it where
 * the locale comes from the request rather than from the process — an HTTP
 * handler serving several languages, a mail template, a cron job.
 */
export function createTranslator(locale: Locale): TranslateFn {
  return (key, ...args) => translate(locale, key, (args as [AnyParams?])[0]);
}

/**
 * Translates a key in the current locale. The plain function: works anywhere,
 * React or not. Inside a component prefer `useTranslations()`, which re-renders
 * when the locale changes.
 */
export const t: TranslateFn = (key, ...args) =>
  translate(getLocale(), key, (args as [AnyParams?])[0]);
