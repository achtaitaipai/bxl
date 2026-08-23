import { Drawer as ArkDrawer } from '@ark-ui/react/drawer';
import { Portal } from '@ark-ui/react/portal';

/*
 * Ark's drawer, re-exported part by part like `Dialog` — the same machine a
 * dialog is, plus the one thing a phone expects of a box that comes up from the
 * bottom edge: it follows the thumb, and it leaves the way it came.
 *
 * Ark owns all of that. The drag, the velocity and the distance past which a
 * swipe means « close » rather than « put it back », the transform it publishes
 * as `--drawer-translate-y` for the stylesheet to animate, `data-swipe-direction`
 * for the sides that have to know which edge they are on — and everything it
 * already owned as a dialog: the focus trap, the return of focus, Escape, the
 * click outside, `aria-modal` and the two ids that tie a title and a description
 * to it.
 *
 * Deliberately not in `src/index.ts`. `DialogShell` is the only thing that opens
 * one, and the three parts a caller places by hand — `DialogTitle`,
 * `DialogDescription`, `DialogCloseTrigger` — already answer to whichever of the
 * two machines is in force. See the context in `#components/dialog`.
 */
export const Drawer = ArkDrawer.Root;
export const DrawerTrigger = ArkDrawer.Trigger;
export const DrawerBackdrop = ArkDrawer.Backdrop;
export const DrawerPositioner = ArkDrawer.Positioner;
export const DrawerContent = ArkDrawer.Content;
export const DrawerGrabber = ArkDrawer.Grabber;
export const DrawerGrabberIndicator = ArkDrawer.GrabberIndicator;
export const DrawerTitle = ArkDrawer.Title;
export const DrawerDescription = ArkDrawer.Description;
export const DrawerCloseTrigger = ArkDrawer.CloseTrigger;
export const DrawerPortal = Portal;
