/**
 * What the feed's two menus — the ordering and the size of the grid — are drawn
 * with.
 *
 * Written once because they open from the same line, a couple of centimetres
 * apart: a padding or a highlight changed on one of them and not the other reads
 * as a mistake, and nothing but the eye would catch it. The classes are the
 * caller's rather than the design system's on purpose — `@repo/ui` re-exports
 * Ark's menu bare, which is what lets one menu be a strip of commands and the
 * next one a setting.
 *
 * `data-highlighted` is what Ark sets on the item the keyboard or the pointer is
 * on; a CSS `:hover` alone would light up a second item while the keyboard sat
 * elsewhere.
 */
export const MENU_CONTENT_CLASS =
  'menu-content z-50 min-w-48 border border-foreground bg-surface p-1 outline-none';

export const MENU_ITEM_CLASS =
  'flex cursor-pointer items-center gap-3 px-3 py-2 text-label font-medium tracking-[0.02em] outline-none data-highlighted:bg-foreground data-highlighted:text-primary-foreground';
