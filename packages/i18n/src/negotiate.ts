import { DEFAULT_LOCALE, LOCALES, type Locale } from '#translations';

function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

/**
 * The locale an `Accept-Language` header asks for, narrowed to one we ship.
 *
 * Falls back to the default rather than throwing: the header is a preference a
 * browser sends on its own, and an unreadable one is no reason to refuse the
 * request.
 */
export function resolveLocale(header: string | null | undefined): Locale {
  if (!header) return DEFAULT_LOCALE;

  const preferences = header
    .split(',')
    .map((entry) => {
      const [tag = '', ...params] = entry.split(';');
      const quality = params
        .map((param) => /^\s*q=(.+)$/.exec(param)?.[1])
        .find((value) => value !== undefined);

      return {
        tag: tag.trim().toLowerCase(),
        // A malformed quality parses to NaN and drops the entry below, which is
        // what `q=0` — "not acceptable" — asks for anyway.
        quality: quality === undefined ? 1 : Number(quality),
      };
    })
    .filter(({ tag, quality }) => tag !== '' && quality > 0)
    // Sort is stable, so entries of equal quality keep the order the header
    // listed them in — which is itself the preference.
    .sort((a, b) => b.quality - a.quality);

  for (const { tag } of preferences) {
    // `*` means "anything", and the default is our anything.
    if (tag === '*') break;
    if (isLocale(tag)) return tag;

    // `en-GB` asks for English, and English is what `en` ships.
    const [primary = ''] = tag.split('-');
    if (isLocale(primary)) return primary;
  }

  return DEFAULT_LOCALE;
}
