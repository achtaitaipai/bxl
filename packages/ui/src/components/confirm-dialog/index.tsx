import type { ReactNode } from 'react';

import { Button, type ButtonProps } from '#components/button';
import { DialogDescription, DialogTitle } from '#components/dialog';
import { DialogShell } from '#components/dialog-shell';
import { ErrorText } from '#components/error-text';

export type ConfirmDialogProps = {
  /**
   * Controlled, and mandatory: this is opened by an item of a menu, and Ark
   * dismisses a menu on select — so the dialog lives beside the menu rather
   * than inside it, and whoever holds the two holds this. See `ConfirmButton`
   * for the cheaper shape, which is the right one wherever the control itself
   * has room to arm.
   */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The question, in the poster face. It is what names the dialog. */
  title: ReactNode;
  /** What the act costs, when that is not obvious from its name. */
  description?: ReactNode;
  /** Names the act rather than answering « yes » — see `ConfirmButton`. */
  confirmLabel: string;
  /** Shown in place of `confirmLabel` while the act is in flight. */
  pendingLabel?: string;
  cancelLabel: string;
  pending?: boolean;
  /**
   * What the last attempt failed with. Here rather than behind the reader:
   * the gesture was asked for in this box, so this is where it reports — and a
   * failed act leaves the dialog open, with the question still on it.
   */
  error?: ReactNode;
  /** How the confirming button looks. The way out is always quiet. */
  variant?: ButtonProps['variant'];
  onConfirm: () => void;
};

/**
 * A question with two answers, over the page it is about.
 *
 * The modal half of `ConfirmButton`, for the acts that are reached from a menu:
 * an item cannot arm itself, since selecting it closes the menu it is in, and a
 * menu is no place to report a failure or a wait either. So the item opens
 * this, and this carries the whole exchange — the question, what it costs, the
 * two labels, the pending state and whatever the server answered.
 *
 * Both labels name the act, for the reason `ConfirmButton` gives: a reader who
 * has stopped to think should be able to read what they are about to do off the
 * button rather than off the sentence above it.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  pendingLabel,
  cancelLabel,
  pending = false,
  error,
  variant = 'destructive',
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <DialogShell
      open={open}
      onOpenChange={(details) => onOpenChange(details.open)}
      // `alertdialog` rather than `dialog`: this box is a question that has to
      // be answered before anything else happens, and the role is what says so
      // to a screen reader — Ark points it at the title and the description
      // below rather than waiting for them to be tabbed into. It is the role
      // Ark's own « open a dialog from a menu » example uses, and this is that
      // exact shape.
      role="alertdialog"
      // No header: the question titles itself below, in the display face, and
      // it is answered by its own two buttons rather than dismissed from a
      // corner — the shape `PublishConfirmDialog` already asks its question in.
      header={false}
      size="md"
      height="auto"
      inset
    >
      <DialogTitle className="font-display text-2xl tracking-[0.005em] text-balance uppercase">
        {title}
      </DialogTitle>

      {description && (
        <DialogDescription className="text-body text-muted-foreground">
          {description}
        </DialogDescription>
      )}

      {error && <ErrorText size="xs">{error}</ErrorText>}

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button variant={variant} disabled={pending} onClick={onConfirm}>
          {pending ? (pendingLabel ?? confirmLabel) : confirmLabel}
        </Button>
        <Button
          variant="ghost"
          disabled={pending}
          onClick={() => onOpenChange(false)}
        >
          {cancelLabel}
        </Button>
      </div>
    </DialogShell>
  );
}
