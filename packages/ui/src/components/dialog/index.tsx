import { createContext, useContext, type RefAttributes } from 'react';
import { Dialog as ArkDialog } from '@ark-ui/react/dialog';
import type {
  DialogCloseTriggerProps,
  DialogDescriptionProps,
  DialogTitleProps,
} from '@ark-ui/react/dialog';
import { Portal } from '@ark-ui/react/portal';

import {
  DrawerCloseTrigger,
  DrawerDescription,
  DrawerTitle,
} from '#components/drawer';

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
export const DialogPortal = Portal;

/**
 * Which of Ark's two modal machines is drawing the box around this subtree.
 *
 * `DialogShell` opens a drawer on a phone and a dialog on anything wider, and
 * the three parts below are the ones a caller places inside it by hand — a
 * title in the display face, a description read out with it, a way out of its
 * own. Each is wired to its machine through a React context Ark *throws*
 * without, so a `DialogTitle` written for the dialog would take the screen down
 * the moment it was read on a phone.
 *
 * This is what keeps the call sites out of it: they ask for the part, and the
 * shell in force is what decides which one they get.
 */
const ModalShapeContext = createContext<'dialog' | 'drawer'>('dialog');

/** Set by `DialogShell`, and by nothing else. Not exported by the package. */
export const ModalShapeProvider = ModalShapeContext.Provider;

/** What names the box to a screen reader — Ark points `aria-labelledby` at it. */
export function DialogTitle(
  props: DialogTitleProps & RefAttributes<HTMLHeadingElement>,
) {
  return useContext(ModalShapeContext) === 'drawer' ? (
    <DrawerTitle {...props} />
  ) : (
    <ArkDialog.Title {...props} />
  );
}

/** Read out with the title rather than found later, by `aria-describedby`. */
export function DialogDescription(
  props: DialogDescriptionProps & RefAttributes<HTMLDivElement>,
) {
  return useContext(ModalShapeContext) === 'drawer' ? (
    <DrawerDescription {...props} />
  ) : (
    <ArkDialog.Description {...props} />
  );
}

/** Closes the box it stands in, whichever of the two that is. */
export function DialogCloseTrigger(
  props: DialogCloseTriggerProps & RefAttributes<HTMLButtonElement>,
) {
  return useContext(ModalShapeContext) === 'drawer' ? (
    <DrawerCloseTrigger {...props} />
  ) : (
    <ArkDialog.CloseTrigger {...props} />
  );
}
