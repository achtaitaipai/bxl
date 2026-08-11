import { t } from '@repo/i18n';

/**
 * The `meta` of a route's `head`, holding the browser tab title.
 *
 * `head` is evaluated when the route matches, outside of React, which is why it
 * takes the plain `t` rather than the hook. Pass the page name already
 * translated: `pageTitle(t('home.title'))`.
 */
export function pageTitle(page: string) {
  return [{ title: t('app.documentTitle', { page, app: t('app.name') }) }];
}
