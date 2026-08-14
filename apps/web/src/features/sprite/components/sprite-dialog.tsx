import type { ReactNode } from 'react';
import {
  Button,
  Dialog,
  DialogBackdrop,
  DialogCloseTrigger,
  DialogContent,
  DialogPortal,
  DialogPositioner,
  DialogTitle,
  DialogTrigger,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

type SpriteDialogProps = {
  /** Controlled, because the query inside only leaves once it is open. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The control that opens it — rendered as the trigger itself, not wrapped. */
  trigger: ReactNode;
  title: string;
  children: ReactNode;
};

/**
 * The shell the fiche's two lists share: who liked the sprite, and what was
 * drawn out of it.
 *
 * Both are the same modal with a different list in it — a title, a way out, and
 * a body that scrolls when it outgrows the screen — so the shape lives here and
 * each of them owns only its rows. Ark's dialog is what makes it a dialog: the
 * focus trap, the return of focus to the trigger, Escape and the click outside.
 *
 * Capped at four fifths of the viewport rather than at a height: a list of two
 * readers must not open a box for twenty, and a list of two hundred must not
 * run off the bottom of the screen.
 */
export function SpriteDialog({
  open,
  onOpenChange,
  trigger,
  title,
  children,
}: SpriteDialogProps) {
  const { t } = useTranslations();

  return (
    <Dialog open={open} onOpenChange={(details) => onOpenChange(details.open)}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogPortal>
        <DialogBackdrop className="fixed inset-0 z-50 bg-foreground/50" />
        <DialogPositioner className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <DialogContent className="flex max-h-[80dvh] w-full max-w-md flex-col border border-foreground bg-surface outline-none">
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-foreground px-4 py-3">
              {/* The same mono capitals the fiche names everything in — this is
                  a label over a list, not a heading over a page. */}
              <DialogTitle className="font-mono text-label tracking-[0.16em] uppercase">
                {title}
              </DialogTitle>
              <DialogCloseTrigger
                aria-label={t('common.close')}
                className="cursor-pointer px-1 text-lg leading-none text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span aria-hidden>×</span>
              </DialogCloseTrigger>
            </div>

            {/* The one part that scrolls, so the title and the way out stay put. */}
            <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
          </DialogContent>
        </DialogPositioner>
      </DialogPortal>
    </Dialog>
  );
}

type SpriteDialogMoreProps = {
  hasMore: boolean;
  pending: boolean;
  onMore: () => void;
  /** What went wrong fetching the *next* page; the first one is the body's. */
  error: string | null;
};

/**
 * The foot of either list: one more page, on request.
 *
 * A button rather than the sentinel the feed scrolls onto — a modal is a short
 * list read on purpose, and an observer inside a scroller that may never be
 * scrolled would fetch a second page nobody asked for.
 */
export function SpriteDialogMore({
  hasMore,
  pending,
  onMore,
  error,
}: SpriteDialogMoreProps) {
  const { t } = useTranslations();

  if (!hasMore && !error) return null;

  return (
    <div className="mt-4 flex flex-col items-center gap-2">
      {hasMore && (
        <Button variant="ghost" size="sm" disabled={pending} onClick={onMore}>
          {pending ? t('common.loading') : t('common.showMore')}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
