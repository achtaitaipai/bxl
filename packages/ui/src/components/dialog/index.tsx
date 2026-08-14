import { Dialog as ArkDialog } from '@ark-ui/react/dialog';
import { Portal } from '@ark-ui/react/portal';

/*
 * Ark's dialog, re-exported part by part like `Menu` — the styling stays with
 * the screen that opens one, since a modal is a shape rather than a look.
 *
 * Ark owns what makes it a dialog and not a box: the focus trap, the return of
 * focus to whatever opened it, Escape, the click outside, `aria-modal` and the
 * two ids that tie the title and the description to it.
 */
export const Dialog = ArkDialog.Root;
export const DialogTrigger = ArkDialog.Trigger;
export const DialogBackdrop = ArkDialog.Backdrop;
export const DialogPositioner = ArkDialog.Positioner;
export const DialogContent = ArkDialog.Content;
export const DialogTitle = ArkDialog.Title;
export const DialogDescription = ArkDialog.Description;
export const DialogCloseTrigger = ArkDialog.CloseTrigger;
export const DialogPortal = Portal;
