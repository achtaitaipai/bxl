import type { AriaAttributes, ReactElement, ReactNode } from 'react';
import { cloneElement } from 'react';
import { Field as ArkField } from '@ark-ui/react/field';

import { Button, type ButtonProps } from '#components/button';
import { Tooltip } from '#components/tooltip';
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
   * A control of its own beside the field's — a button that fills it in, say,
   * which is what `FieldAction` below is shaped for. Here rather than in
   * `children`, which Ark takes over through `asChild`: a row wrapped around
   * the input there would be handed the input's id and wiring. The hint and the
   * error stay under the two of them.
   */
  action?: ReactNode;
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
  action,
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
      <ControlRow action={action}>
        {Control ? (
          <Control asChild>{children}</Control>
        ) : (
          // No Ark part wraps this one, and a control outside the anatomy
          // gets none of the wiring: the hint and the error below would render
          // next to something that never points at them, so a screen reader
          // would reach the message only by wandering onto it. The same three
          // attributes an input receives, read off the field's own context and
          // handed over.
          <ArkField.Context>
            {(field) =>
              // The cast is the prop's contract made checkable at one place: a
              // `ReactElement` says nothing about what it accepts, and this
              // branch is the one that hands attributes over directly.
              cloneElement(children as ReactElement<AriaAttributes>, {
                'aria-describedby': field.ariaDescribedby,
                'aria-invalid': field.invalid || undefined,
                // Ark points an invalid control at its error text this way
                // rather than through `aria-describedby`; matching it keeps the
                // two branches announcing the same thing.
                'aria-errormessage': field.invalid
                  ? field.ids.errorText
                  : undefined,
              })
            }
          </ArkField.Context>
        )}
      </ControlRow>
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

/**
 * The control alone, or the control and its action as one piece. No wrapper at
 * all without an action, so every field that has none renders as it always
 * has.
 *
 * One piece rather than two boxes a gap apart: the action works on this field
 * and nothing else, and a button standing off on its own reads as a second
 * control of the form. So they share an edge — the action gives up its left
 * border to the control's right one, which is the one that turns red on a
 * refusal. The theme's fields are square (`--radius-field`), which is what lets
 * them meet without either giving up a corner.
 *
 * Whichever of the two has the keyboard is lifted over the other, or its
 * neighbour would paint over half of its focus ring.
 */
function ControlRow({
  action,
  children,
}: {
  action: ReactNode;
  children: ReactNode;
}) {
  if (!action) return children;

  return (
    <div className="flex [&>*]:focus-visible:relative [&>*]:focus-visible:z-10 [&>*+*]:border-l-0">
      {children}
      {action}
    </div>
  );
}

export type FieldActionProps = Omit<
  ButtonProps,
  'variant' | 'size' | 'aria-label'
> & {
  /**
   * What the button does, in words. It shows an icon and nothing else, so this
   * is its accessible name, and the tooltip that says it to everyone else.
   */
  label: string;
};

/**
 * The button a field's `action` is, in the shape that joins it: square, as tall
 * as the control, in the outline the controls wear — so that the two read as
 * one piece. `ControlRow` above does the joining; this is what gets joined.
 *
 * Icon-only, which is what fits beside a field without taking its width, and
 * the reason `label` is required rather than optional: a square with a glyph
 * in it has no other name.
 */
export function FieldAction({
  label,
  className,
  children,
  ...props
}: FieldActionProps) {
  return (
    <Tooltip label={label}>
      <Button
        type="button"
        variant="outline"
        aria-label={label}
        className={cn('w-10 px-0', className)}
        {...props}
      >
        {children}
      </Button>
    </Tooltip>
  );
}
