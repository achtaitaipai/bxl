import { Menu as ArkMenu } from '@ark-ui/react/menu';
import { Portal } from '@ark-ui/react/portal';

export const Menu = ArkMenu.Root;
export const MenuTrigger = ArkMenu.Trigger;
export const MenuIndicator = ArkMenu.Indicator;
export const MenuPositioner = ArkMenu.Positioner;
export const MenuContent = ArkMenu.Content;
export const MenuItem = ArkMenu.Item;
export const MenuPortal = Portal;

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
