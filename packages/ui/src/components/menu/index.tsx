import { Menu as ArkMenu } from '@ark-ui/react/menu';
import { Portal } from '@ark-ui/react/portal';

import { tv } from '#lib/tv';

export const Menu = ArkMenu.Root;
export const MenuTrigger = ArkMenu.Trigger;
export const MenuIndicator = ArkMenu.Indicator;
export const MenuPositioner = ArkMenu.Positioner;
export const MenuContent = ArkMenu.Content;
export const MenuItem = ArkMenu.Item;
export const MenuPortal = Portal;

/*
 * The item that is itself a menu.
 *
 * A nested `Menu` around it is what makes it one — Ark wires the two together
 * through context, opens the second on hover and on the right arrow, and keeps
 * the parent's own item highlighted while it is open. It is how a strip of
 * commands holds a question with four answers without becoming a list of four
 * commands.
 */
export const MenuTriggerItem = ArkMenu.TriggerItem;

/*
 * A menu that holds a choice rather than a list of things to do.
 *
 * Ark's radio parts carry what `MenuItem` cannot: which of the items is the one
 * in force, announced as such, with the arrow keys moving a selection instead of
 * a highlight. The indicator is the tick beside it — a part rather than a mark
 * the caller draws under a condition, so the thing that says « this one » is in
 * the accessibility tree and not only on screen.
 *
 * Re-exported bare like everything above it: this package's menu is Ark's, and
 * the classes are the caller's, which is what lets one menu be a strip of
 * commands and the next one a setting.
 */
export const MenuRadioItemGroup = ArkMenu.RadioItemGroup;
export const MenuRadioItem = ArkMenu.RadioItem;
export const MenuItemIndicator = ArkMenu.ItemIndicator;
export const MenuItemText = ArkMenu.ItemText;
export const MenuSeparator = ArkMenu.Separator;

/**
 * What a menu is drawn with.
 *
 * The parts above are Ark's, bare, so that one menu can be a strip of commands
 * and the next one a setting. The skin is not — three menus opened within a
 * couple of centimetres of each other, and a padding or a highlight changed on
 * one and not the others reads as a mistake that nothing but the eye catches.
 *
 * `menu-content` is the `@utility` in `styles.css` that animates the panel in;
 * it is named there rather than inlined here because a keyframe cannot be
 * written as a Tailwind class.
 */
export const menuContentVariants = tv({
  base: 'menu-content z-50 border border-foreground bg-surface p-1 outline-none',
  variants: {
    // Wide enough for the longest label in it — a menu that resizes between two
    // openings reads as a different menu.
    width: { md: 'min-w-48', lg: 'min-w-52' },
  },
  defaultVariants: { width: 'md' },
});

/**
 * `data-highlighted` is what Ark sets on the item the keyboard or the pointer is
 * on; a CSS `:hover` alone would light up a second item while the keyboard sat
 * elsewhere. `data-disabled` is in the base rather than appended by the one item
 * that can be busy — it costs nothing on the items that never are.
 */
export const menuItemVariants = tv({
  base: 'flex cursor-pointer px-3 py-2 text-label font-medium tracking-[0.02em] outline-none data-highlighted:bg-foreground data-highlighted:text-primary-foreground data-disabled:pointer-events-none data-disabled:opacity-50',
  variants: {
    align: {
      /** A label, and whatever stands beside it — a tick, a glyph. */
      center: 'items-center gap-3',
      /** A label at one end and its measure at the other, sat on one baseline. */
      split: 'items-baseline justify-between gap-6',
    },
  },
  defaultVariants: { align: 'center' },
});
