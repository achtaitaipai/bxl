import type { AriaAttributes, ReactElement, ReactNode } from 'react';
import { cloneElement } from 'react';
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
  /**
   * Which Ark control part wraps `children`, or `none` for a control that is
   * not a form element at all — `PixelEditor` is a `div` with `role="grid"`,
   * which would be handed input attributes it has no use for. That control
   * names itself, so the label below stays a plain `span` rather than a
   * `<label>` pointing at an id nothing carries.
   */
  as?: keyof typeof CONTROL_PARTS | 'none';
  /**
   * The control, as a single element — typically `<Input />`. Ark hands it the
   * generated id and the `aria-describedby` / `aria-invalid` wiring through
   * `asChild`, so the control itself stays a plain styled input.
   *
   * Under `as="none"` there is no Ark part to do that, so the same three
   * attributes are handed over directly — see the branch below. The element
   * has to forward them to whatever carries its role.
   */
  children: ReactElement;
};

const LABEL_CLASS = 'text-label font-medium tracking-[0.02em] text-foreground';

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
  const Control = as === 'none' ? null : CONTROL_PARTS[as];

  return (
    <ArkField.Root
      invalid={!!error}
      required={required}
      disabled={disabled}
      className={cn('flex flex-col gap-1.5', className)}
    >
      {Control ? (
        <ArkField.Label className={LABEL_CLASS}>
          {label}
          <ArkField.RequiredIndicator className="ml-0.5 text-destructive" />
        </ArkField.Label>
      ) : (
        <span className={LABEL_CLASS}>{label}</span>
      )}
      {Control ? (
        <Control asChild>{children}</Control>
      ) : (
        // No Ark part wraps this one, and a control outside the anatomy gets
        // none of the wiring: the hint and the error below would render next to
        // something that never points at them, so a screen reader would reach
        // the message only by wandering onto it. The same three attributes an
        // input receives, read off the field's own context and handed over.
        <ArkField.Context>
          {(field) =>
            // The cast is the prop's contract made checkable at one place: a
            // `ReactElement` says nothing about what it accepts, and this
            // branch is the one that hands attributes over directly.
            cloneElement(children as ReactElement<AriaAttributes>, {
              'aria-describedby': field.ariaDescribedby,
              'aria-invalid': field.invalid || undefined,
              // Ark points an invalid control at its error text this way rather
              // than through `aria-describedby`; matching it keeps the two
              // branches announcing the same thing.
              'aria-errormessage': field.invalid
                ? field.ids.errorText
                : undefined,
            })
          }
        </ArkField.Context>
      )}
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
