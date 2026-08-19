import type { ReactNode } from 'react';
import { Button, DialogShell, ErrorText } from '@repo/ui';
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
 * Both are the same modal with a different list in it, so all this adds to
 * `DialogShell` is the wording — the package takes its labels as props with
 * English defaults, and this is where the app's own come in.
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
    <DialogShell
      open={open}
      onOpenChange={(details) => onOpenChange(details.open)}
      trigger={trigger}
      title={title}
      closeLabel={t('common.close')}
      size="md"
      height="tall"
      scroll
    >
      {children}
    </DialogShell>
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
      {error && <ErrorText size="xs">{error}</ErrorText>}
    </div>
  );
}
