import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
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
  ModalShapeProvider,
} from '#components/dialog';
import {
  Drawer,
  DrawerBackdrop,
  DrawerContent,
  DrawerGrabber,
  DrawerGrabberIndicator,
  DrawerPortal,
  DrawerPositioner,
  DrawerTrigger,
} from '#components/drawer';
import { CloseIcon } from '#components/icons';
import { tv, type VariantProps } from '#lib/tv';

/**
 * The box every modal is drawn in.
 *
 * Ark is what makes it a dialog — the focus trap, the return of focus to the
 * trigger, Escape and the click outside. What is here is only the shape around
 * it: a ground over the page, a bordered plate, a label in the mono capitals the
 * app names things in, and a way out beside it.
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

/**
 * …and the shape the same box takes on a phone, where a plate floating in the
 * middle of the screen is the wrong object: it is reached with a thumb, from
 * the bottom of a hand, and the corner a dialog puts its way out in is the far
 * end of the screen from there.
 *
 * So it comes up from the edge instead, full width, and leaves the way it came
 * — Ark's drawer, which is the dialog machine plus the drag. The proportions a
 * dialog is given are dropped rather than translated: `size` is the width of the
 * phone, and `height` is the one cap below, since a sheet that covers the page
 * it is about has stopped being a sheet.
 */
export const drawerShellVariants = tv({
  slots: {
    backdrop: 'drawer-backdrop fixed inset-0 z-50 bg-foreground/50',
    // `--keyboard-inset` is written by `useKeyboardInset` below, and is what
    // holds the sheet above an on-screen keyboard rather than behind it.
    positioner:
      'fixed inset-0 z-50 flex justify-center pb-[var(--keyboard-inset,0px)]',
    // The two sides keep a border of their own even though the screen crops
    // them, and that is not decoration: a part laid edge to edge inside the
    // plate is two pixels narrower than the plate, and the popup a `Combobox`
    // hangs under an `inset` field takes those two back so as to land on the
    // plate's own sides. A sheet without them is a sheet whose suggestions are
    // two pixels too wide, and hanging off the right of the screen.
    content: [
      'drawer-content relative flex w-full flex-col border-foreground bg-surface outline-none',
      'max-h-[calc(88dvh-var(--keyboard-inset,0px))]',
    ],
    // The handle. It is the part that says the sheet can be pushed back down,
    // and Ark makes it drag the whole plate — the plate itself drags too, so
    // this is an affordance rather than the only way in.
    grabber: 'flex shrink-0 cursor-grab items-center justify-center py-2.5',
    grabberIndicator: 'h-1 w-10 bg-border',
  },
  variants: {
    /**
     * Which edge it is hung from — the same word the dialog aligns itself with,
     * since it says the same thing: a box held above the middle is one whose
     * content grows downward, and downward from the bottom edge is off the
     * screen. Ark reads it as the direction a swipe dismisses it in.
     */
    align: {
      center: {
        positioner: 'items-end',
        content: 'border-x border-t border-foreground',
      },
      top: {
        positioner: 'items-start',
        content: 'border-x border-b border-foreground',
      },
    },
    inset: {
      true: { content: 'gap-4 p-6' },
    },
  },
  defaultVariants: { align: 'center' },
});

/**
 * …and what the box wears whichever of the two drew it — see `ShellChrome`.
 *
 * Its own `tv` rather than four more slots on the plate's, because the sheet
 * wears them too and neither shell's variants have any business reaching them:
 * a plate that grows a variant touching `body` would otherwise change what the
 * sheet renders, silently, since the chrome is drawn from the plate's set with
 * no variant passed at all. A part both shapes share is a set both shapes read.
 */
const shellChromeVariants = tv({
  slots: {
    header:
      'flex shrink-0 items-center justify-between gap-4 border-b border-foreground px-4 py-3',
    title: 'font-mono text-label tracking-[0.16em] uppercase',
    close:
      'cursor-pointer px-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
    body: 'min-h-0 flex-1 overflow-y-auto p-4',
  },
});

export type DialogShellProps = Omit<
  DialogRootProps,
  // `children` and `open` are re-declared below. The last two are the dialog
  // machine's alone — the drawer has no `persistentElements`, and the two `ids`
  // maps name different parts — so they are off the shell's contract rather
  // than being a prop that works on a laptop and throws on a phone.
  'children' | 'open' | 'ids' | 'persistentElements'
> &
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

/**
 * Below this the box is a sheet rather than a plate. Tailwind's `sm` to the
 * digit, because both halves have to agree on where the shape changes: this
 * decides which machine is mounted, and the classes in `styles.css` decide what
 * it looks like once it is.
 */
const PHONE_VIEWPORT = '(width < 40rem)';

/**
 * Whether the screen is a phone's — read when the box opens, and not again
 * while it is up.
 *
 * The two shapes are two Ark machines and so two subtrees: crossing the
 * breakpoint swaps one for the other and mounts everything inside afresh. A
 * phone turned on its side crosses it, and a reader halfway through a form
 * would pay for the rotation with what they had typed. So the query is watched
 * only while the box is closed, which is the one moment a swap costs nothing.
 */
function usePhoneViewport(open: boolean) {
  const [phone, setPhone] = useState(
    () => window.matchMedia(PHONE_VIEWPORT).matches,
  );

  useEffect(() => {
    if (open) return;

    const query = window.matchMedia(PHONE_VIEWPORT);
    setPhone(query.matches);

    const onChange = (event: MediaQueryListEvent) => setPhone(event.matches);
    query.addEventListener('change', onChange);

    return () => query.removeEventListener('change', onChange);
  }, [open]);

  return phone;
}

/**
 * Under this many pixels, the gap between the two viewports is not a keyboard.
 *
 * A browser's own furniture separates them too: iOS Safari's layout viewport is
 * the tall one, toolbars and all, so a page simply read with the address bar
 * showing measures some eighty pixels of difference and no keys at all. Pushing
 * the sheet up by that would leave it floating off the bottom edge the whole
 * time it is open — and, worse, leave it visible in the strip below itself once
 * it had been translated its own height away.
 *
 * A keyboard is never this short where a sheet is drawn: below `40rem` the
 * screen is a phone held upright, and no upright phone's keyboard is under a
 * quarter of it. So a gap smaller than this is furniture, and furniture is
 * already accounted for — the sheet is laid against the viewport, not under it.
 */
const MIN_KEYBOARD_INSET = 140;

/**
 * How much of the screen the on-screen keyboard has taken, on the element the
 * returned ref is put on.
 *
 * A sheet is `position: fixed` against the bottom of the *layout* viewport, and
 * that viewport does not shrink when a keyboard opens — iOS leaves it exactly
 * where it was and slides the visual viewport over it, so a field a reader has
 * just tapped ends up behind the keys they are meant to type on. The difference
 * between the two viewports is the height of the keyboard, and pushing the
 * sheet up by it puts the field back on the screen. It is also what the plate's
 * own cap subtracts, so a tall sheet gives up its bottom rather than its title.
 *
 * Zero everywhere else: on a desktop the two viewports are the same height, on
 * Android the layout viewport shrinks with the keyboard and there is nothing
 * left to correct, and a browser without `visualViewport` never writes the
 * variable at all.
 */
function useKeyboardInset(open: boolean) {
  const positioner = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!open || !viewport) return;

    const element = positioner.current;

    const update = () => {
      const gap = window.innerHeight - viewport.height - viewport.offsetTop;

      element?.style.setProperty(
        '--keyboard-inset',
        gap < MIN_KEYBOARD_INSET ? '0px' : `${Math.round(gap)}px`,
      );
    };

    update();
    viewport.addEventListener('resize', update);
    // The visual viewport is scrolled, not resized, when the keyboard is
    // already up and the reader moves between two fields.
    viewport.addEventListener('scroll', update);

    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      // Dropped on the way out rather than left behind: the sheet leaves by
      // being translated its own height downward, and a positioner still
      // padded by a keyboard that is itself closing translates it to a stop
      // inside the strip the padding opened — a plate that slides down, halts,
      // and sits there until React unmounts it.
      element?.style.removeProperty('--keyboard-inset');
    };
  }, [open]);

  return positioner;
}

/**
 * What a box wears whichever machine drew it: the label in mono capitals, the
 * way out beside it, and — when the caller asked for it — the one part that
 * scrolls under them.
 *
 * The parts are the shape-aware ones from `#components/dialog`, so this renders
 * correctly inside either of the two shells below, and they are drawn from
 * `shellChromeVariants` — the set neither shell owns.
 */
function ShellChrome({
  header,
  title,
  closeLabel,
  scroll,
  children,
}: Required<Pick<DialogShellProps, 'header' | 'closeLabel' | 'scroll'>> &
  Pick<DialogShellProps, 'title' | 'children'>) {
  const slots = shellChromeVariants();

  return (
    <>
      {header && (
        <div className={slots.header()}>
          <DialogTitle className={slots.title()}>{title}</DialogTitle>
          <DialogCloseTrigger aria-label={closeLabel} className={slots.close()}>
            <CloseIcon className="size-4" />
          </DialogCloseTrigger>
        </div>
      )}
      {scroll ? <div className={slots.body()}>{children}</div> : children}
    </>
  );
}

/** The plate, floating over the page. Every screen wider than a phone. */
function ShellDialog({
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
    <ModalShapeProvider value="dialog">
      <Dialog open={open} {...props}>
        {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
        <DialogPortal>
          <DialogBackdrop className={slots.backdrop()} />
          <DialogPositioner className={slots.positioner()}>
            <DialogContent
              ref={contentRef}
              className={slots.content({ class: className })}
            >
              <ShellChrome
                header={header}
                title={title}
                closeLabel={closeLabel}
                scroll={scroll}
              >
                {children}
              </ShellChrome>
            </DialogContent>
          </DialogPositioner>
        </DialogPortal>
      </Dialog>
    </ModalShapeProvider>
  );
}

/** The sheet, hung from an edge of the screen. Phones. */
function ShellDrawer({
  open,
  trigger,
  title,
  header = true,
  closeLabel = 'Close',
  scroll = false,
  contentRef,
  align,
  inset,
  className,
  children,
  ...props
}: Omit<DialogShellProps, 'size' | 'height'>) {
  const slots = drawerShellVariants({ align, inset });
  const positioner = useKeyboardInset(open);

  return (
    <ModalShapeProvider value="drawer">
      <Drawer
        open={open}
        swipeDirection={align === 'top' ? 'up' : 'down'}
        {...props}
      >
        {trigger && <DrawerTrigger asChild>{trigger}</DrawerTrigger>}
        <DrawerPortal>
          <DrawerBackdrop className={slots.backdrop()} />
          <DrawerPositioner ref={positioner} className={slots.positioner()}>
            <DrawerContent
              ref={contentRef}
              className={slots.content({ class: className })}
            >
              {/* Only on the sheet that comes up from the bottom. A handle
                  under a box hung from the top edge is a handle at the bottom
                  of it, which is neither where the thumb is nor what the
                  gesture would be. */}
              {align !== 'top' && (
                <DrawerGrabber className={slots.grabber()}>
                  <DrawerGrabberIndicator
                    className={slots.grabberIndicator()}
                  />
                </DrawerGrabber>
              )}
              <ShellChrome
                header={header}
                title={title}
                closeLabel={closeLabel}
                scroll={scroll}
              >
                {children}
              </ShellChrome>
            </DrawerContent>
          </DrawerPositioner>
        </DrawerPortal>
      </Drawer>
    </ModalShapeProvider>
  );
}

/**
 * One box, two shapes: a plate over the page, or a sheet up from its edge.
 *
 * The call sites say nothing about which — they describe a modal, and the screen
 * it is read on decides what that is. See `usePhoneViewport` for when the
 * decision is taken, and `drawerShellVariants` for what a sheet does with the
 * proportions a plate was given.
 */
export function DialogShell({ size, height, ...props }: DialogShellProps) {
  // The plate's two proportions are split off here rather than dropped inside
  // the sheet: they are the one part of the contract a drawer has no answer to,
  // and taking them off its props is what says so — see `drawerShellVariants`.
  return usePhoneViewport(props.open) ? (
    <ShellDrawer {...props} />
  ) : (
    <ShellDialog size={size} height={height} {...props} />
  );
}
