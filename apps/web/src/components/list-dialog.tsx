import type { ReactNode } from 'react';
import { Button, DialogShell, ErrorText } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

type ListDialogProps = {
  /** Controlled, because the query inside only leaves once it is open. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The control that opens it — rendered as the trigger itself, not wrapped. */
  trigger: ReactNode;
  title: string;
  children: ReactNode;
};

/**
 * The shell every « who / what is behind this number » list shares: who liked
 * the sprite, what was drawn out of it, and who reported it.
 *
 * In the shared tier rather than in `features/sprite`, where it grew. The
 * moderator's list of reports needs exactly this modal and lives in
 * `features/report`, and one feature never imports another — so it is lifted
 * rather than copied, which is what the lint rule's own message asks for.
 *
 * All it adds to `DialogShell` is the wording: the package takes its labels as
 * props with English defaults, and this is where the app's own come in.
 *
 * Capped at four fifths of the viewport rather than at a height: a list of two
 * readers must not open a box for twenty, and a list of two hundred must not
 * run off the bottom of the screen.
 */
export function ListDialog({
  open,
  onOpenChange,
  trigger,
  title,
  children,
}: ListDialogProps) {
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

type ListDialogMoreProps = {
  hasMore: boolean;
  pending: boolean;
  onMore: () => void;
  /** What went wrong fetching the *next* page; the first one is the body's. */
  error: string | null;
};

/**
 * The foot of any of them: one more page, on request.
 *
 * A button rather than the sentinel the feed scrolls onto — a modal is a short
 * list read on purpose, and an observer inside a scroller that may never be
 * scrolled would fetch a second page nobody asked for.
 */
export function ListDialogMore({
  hasMore,
  pending,
  onMore,
  error,
}: ListDialogMoreProps) {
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
