import { useMemo, useSyncExternalStore } from 'react';

import { getLocale, setLocale, subscribeToLocale } from '#store';
import { createTranslator, type TranslateFn } from '#translate';
import type { Locale } from '#translations';

type UseTranslations = {
  t: TranslateFn;
  locale: Locale;
  setLocale: (locale: Locale) => void;
};

/**
 * The React binding: same `t()` as the plain export, except the component
 * re-renders when `setLocale` is called.
 *
 * `useSyncExternalStore` rather than a context provider — the store already
 * lives outside React, so there is nothing to wrap the app in.
 */
export function useTranslations(): UseTranslations {
  const locale = useSyncExternalStore(subscribeToLocale, getLocale, getLocale);
  const t = useMemo(() => createTranslator(locale), [locale]);

  return { t, locale, setLocale };
}
