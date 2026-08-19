import type { ReactNode, Ref } from 'react';
import type { DialogRootProps } from '@ark-ui/react/dialog';

import {
  Dialog,
  DialogBackdrop,
  DialogCloseTrigger,
  DialogContent,
  DialogPortal,
  DialogPositioner,
  DialogTitle,
  DialogTrigger,
} from '#components/dialog';
import { CloseIcon } from '#components/icons';
import { tv, type VariantProps } from '#lib/tv';

/**
 * The box every modal is drawn in.
 *
 * Ark's dialog is what makes it a dialog — the focus trap, the return of focus
 * to the trigger, Escape and the click outside. What is here is only the shape
 * around it: a ground over the page, a bordered plate, a label in the mono
 * capitals the app names things in, and a way out beside it.
 *
 * The four things callers actually disagree about are variants, so that a
 * modal's proportions are a choice from a list rather than a class string
 * retyped: how far down the plate sits, how wide it may grow, how tall it may
 * grow, and whether it is a framed list or a padded question.
 */
export const dialogShellVariants = tv({
  slots: {
    backdrop: 'fixed inset-0 z-50 bg-foreground/50',
    positioner: 'fixed inset-0 z-50 flex justify-center p-4',
    content:
      'flex w-full flex-col border border-foreground bg-surface outline-none',
    header:
      'flex shrink-0 items-center justify-between gap-4 border-b border-foreground px-4 py-3',
    title: 'font-mono text-label tracking-[0.16em] uppercase',
    close:
      'cursor-pointer px-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
    body: 'min-h-0 flex-1 overflow-y-auto p-4',
  },
  variants: {
    align: {
      center: { positioner: 'items-center' },
      /**
       * Held above the middle. For a dialog whose content grows downward — a
       * field with suggestions under it — since a box centred on an empty field
       * walks up the screen as the answers come in.
       */
      top: { positioner: 'items-start pt-[12vh]' },
    },
    size: {
      md: { content: 'max-w-md' },
      lg: { content: 'max-w-lg' },
      xl: { content: 'max-w-xl' },
    },
    /**
     * A cap rather than a height: a list of two readers must not open a box for
     * twenty, and a list of two hundred must not run off the bottom of the
     * screen. `auto` is for the dialogs that are as tall as what they say.
     */
    height: {
      auto: {},
      tall: { content: 'max-h-[80dvh]' },
      taller: { content: 'max-h-[85dvh]' },
    },
    /**
     * Padding on the plate itself, for a dialog with no header to divide it —
     * a question, rather than a titled list.
     */
    inset: {
      true: { content: 'gap-4 p-6' },
    },
  },
  defaultVariants: { align: 'center', size: 'lg', height: 'taller' },
});

export type DialogShellProps = Omit<DialogRootProps, 'children' | 'open'> &
  VariantProps<typeof dialogShellVariants> & {
    /** Controlled: a dialog holding a query only fetches once it is open. */
    open: boolean;
    /** The control that opens it — rendered *as* the trigger, not wrapped. */
    trigger?: ReactNode;
    /**
     * The label over the content. It is what names the dialog to a screen
     * reader — Ark points `aria-labelledby` at it — so a shell without one is
     * only correct when the caller renders its own `DialogTitle` in `children`.
     */
    title?: ReactNode;
    /** Set `false` to render no header at all and title the dialog yourself. */
    header?: boolean;
    closeLabel?: string;
    /**
     * Wrap `children` in the one part that scrolls, so the title and the way
     * out stay put. Off by default: a dialog holding a form usually wants the
     * scroller *inside* it, above a footer that does not move.
     */
    scroll?: boolean;
    /** The plate itself, for a caller that has to portal into it or focus it. */
    contentRef?: Ref<HTMLDivElement>;
    className?: string;
    children: ReactNode;
  };

export function DialogShell({
  open,
  trigger,
  title,
  header = true,
  closeLabel = 'Close',
  scroll = false,
  contentRef,
  align,
  size,
  height,
  inset,
  className,
  children,
  ...props
}: DialogShellProps) {
  const slots = dialogShellVariants({ align, size, height, inset });

  return (
    <Dialog open={open} {...props}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogPortal>
        <DialogBackdrop className={slots.backdrop()} />
        <DialogPositioner className={slots.positioner()}>
          <DialogContent
            ref={contentRef}
            className={slots.content({ class: className })}
          >
            {header && (
              <div className={slots.header()}>
                <DialogTitle className={slots.title()}>{title}</DialogTitle>
                <DialogCloseTrigger
                  aria-label={closeLabel}
                  className={slots.close()}
                >
                  <CloseIcon className="size-4" />
                </DialogCloseTrigger>
              </div>
            )}
            {scroll ? <div className={slots.body()}>{children}</div> : children}
          </DialogContent>
        </DialogPositioner>
      </DialogPortal>
    </Dialog>
  );
}
