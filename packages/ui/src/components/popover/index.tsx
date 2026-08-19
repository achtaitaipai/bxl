import { Popover as ArkPopover } from '@ark-ui/react/popover';

/*
 * A panel that hangs off something on the page.
 *
 * Re-exported bare, like the dialog and the menu: what Ark supplies here is the
 * behaviour nobody should write twice — the dismiss layer, the click outside,
 * Escape, and the `aria-expanded` / `aria-controls` / `data-state` triple that
 * a trigger has to carry and that is easy to get subtly wrong by hand.
 *
 * There is no skin, because the two things this app hangs off a bar look
 * nothing alike: one is a full-width drawer under a toolbar, the next may be a
 * small card. The classes stay the caller's.
 *
 * `Anchor` is the part worth knowing about. A popover is measured against its
 * trigger by default, which is right for a card under a button and wrong for a
 * drawer under a strip: anchor it to the row instead and give the positioner
 * `sameWidth`, and the panel spans the bar rather than the word that opened it.
 */
export const Popover = ArkPopover.Root;
export const PopoverAnchor = ArkPopover.Anchor;
export const PopoverTrigger = ArkPopover.Trigger;
export const PopoverIndicator = ArkPopover.Indicator;
export const PopoverPositioner = ArkPopover.Positioner;
export const PopoverContent = ArkPopover.Content;
export const PopoverTitle = ArkPopover.Title;
export const PopoverDescription = ArkPopover.Description;
export const PopoverCloseTrigger = ArkPopover.CloseTrigger;
