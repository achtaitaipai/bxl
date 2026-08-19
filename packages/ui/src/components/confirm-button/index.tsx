import { useState } from 'react';

import { Button, type ButtonProps } from '#components/button';

export type ConfirmButtonProps = {
  /** What the control says at rest. */
  label: string;
  /** What it says once armed — name the act, not « yes ». */
  confirmLabel: string;
  /** Shown in place of `confirmLabel` while the act is in flight. */
  pendingLabel?: string;
  cancelLabel: string;
  pending?: boolean;
  onConfirm: () => void;
  /** How the armed button looks. The resting one is always quiet. */
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
};

/**
 * A destructive act behind two clicks: the first arms the control, the second
 * carries it out.
 *
 * Cheaper than a modal, and it keeps the act one click away from an accidental
 * tap without taking the page away to ask. The armed state is deliberately not
 * a variant of `Button` — it is a small machine, and the reason it exists is
 * the second control that appears beside it, which no single button can be.
 *
 * Both labels name the act rather than answering a question: « Delete » then
 * « Really delete », never « Yes ». A reader who has forgotten what they armed
 * can read it off the button.
 */
export function ConfirmButton({
  label,
  confirmLabel,
  pendingLabel,
  cancelLabel,
  pending = false,
  onConfirm,
  variant = 'destructive',
  size = 'sm',
}: ConfirmButtonProps) {
  const [armed, setArmed] = useState(false);

  if (!armed) {
    return (
      <Button variant="ghost" size={size} onClick={() => setArmed(true)}>
        {label}
      </Button>
    );
  }

  return (
    <>
      <Button
        variant={variant}
        size={size}
        onClick={onConfirm}
        disabled={pending}
      >
        {pending ? (pendingLabel ?? confirmLabel) : confirmLabel}
      </Button>
      <Button
        variant="ghost"
        size={size}
        onClick={() => setArmed(false)}
        disabled={pending}
      >
        {cancelLabel}
      </Button>
    </>
  );
}
