import type { ReactElement, ReactNode } from 'react';
import { Field as ArkField } from '@ark-ui/react/field';

import { cn } from '#lib/tv';

// Each part wires the accessibility attributes its element type expects, so the
// control has to be announced rather than inferred from the child.
const CONTROL_PARTS = {
  input: ArkField.Input,
  textarea: ArkField.Textarea,
  select: ArkField.Select,
};

export type FieldProps = {
  label: ReactNode;
  /** When set, replaces `hint` and marks the control invalid. */
  error?: ReactNode;
  hint?: ReactNode;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  /** Which Ark control part wraps `children`. */
  as?: keyof typeof CONTROL_PARTS;
  /**
   * The control, as a single element — typically `<Input />`. Ark hands it the
   * generated id and the `aria-describedby` / `aria-invalid` wiring through
   * `asChild`, so the control itself stays a plain styled input.
   */
  children: ReactElement;
};

export function Field({
  label,
  error,
  hint,
  required,
  disabled,
  className,
  as = 'input',
  children,
}: FieldProps) {
  const Control = CONTROL_PARTS[as];

  return (
    <ArkField.Root
      invalid={!!error}
      required={required}
      disabled={disabled}
      className={cn('flex flex-col gap-1.5', className)}
    >
      <ArkField.Label className="text-label font-medium tracking-[0.02em] text-foreground">
        {label}
        <ArkField.RequiredIndicator className="ml-0.5 text-destructive" />
      </ArkField.Label>
      <Control asChild>{children}</Control>
      {error ? (
        <ArkField.ErrorText className="text-label text-destructive">
          {error}
        </ArkField.ErrorText>
      ) : (
        hint && (
          <ArkField.HelperText className="text-label text-muted-foreground">
            {hint}
          </ArkField.HelperText>
        )
      )}
    </ArkField.Root>
  );
}
