import type { FormEvent, ReactNode } from 'react';

import { Button } from '#components/button';
import { ErrorText } from '#components/error-text';
import { cn } from '#lib/tv';

export type FormCardProps = {
  title: string;
  description: ReactNode;
  submitLabel: string;
  /** Shown on the submit button while the form is in flight. */
  pendingLabel?: string;
  pending: boolean;
  /** A failure that owns the whole form — bad credentials, an email taken. */
  error?: ReactNode;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  /**
   * What pressing the submit button commits to, printed just under it.
   *
   * Above `secondary` rather than below, because it qualifies the button it
   * sits under and not the other way in — and inside the form, so it is read as
   * part of the gesture rather than as a footnote about the page.
   */
  consent?: ReactNode;
  /** Rendered under the submit button — another way in, not another submit. */
  secondary?: ReactNode;
  /** The line under the card: the way to the other form. */
  footer?: ReactNode;
  className?: string;
  /**
   * The fields — optional, because a form can have none.
   *
   * Sign-in is one: its only gesture is the submit button, and what used to be
   * two fields is now a round trip to somebody else's origin. The card is still
   * a form, so the keyboard still reaches the button the way it reached the
   * fields.
   */
  children?: ReactNode;
};

/**
 * A short form that is the whole page: sign in, sign up, ask for a link.
 *
 * `noValidate` on the form is deliberate — the fields are validated against the
 * server's own schema and the wording comes from the app, so the browser's
 * built-in bubbles would be a second, untranslated opinion.
 *
 * The error is a mounted-with-its-message `ErrorText`, never a box that stays
 * put and changes its contents: `role="alert"` only announces what arrives
 * after it, which is why the caller passes `error` rather than an always-there
 * container.
 */
export function FormCard({
  title,
  description,
  submitLabel,
  pendingLabel,
  pending,
  error,
  onSubmit,
  consent,
  secondary,
  footer,
  className,
  children,
}: FormCardProps) {
  return (
    <main className={cn('flex justify-center px-4 py-16', className)}>
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>

        <form
          onSubmit={onSubmit}
          className="mt-8 flex flex-col gap-5"
          noValidate
        >
          {children}

          {error && <ErrorText boxed>{error}</ErrorText>}

          <Button type="submit" disabled={pending}>
            {pending ? (pendingLabel ?? submitLabel) : submitLabel}
          </Button>
          {consent}
          {secondary}
        </form>

        {footer && (
          <p className="mt-6 text-center text-sm text-muted-foreground">
            {footer}
          </p>
        )}
      </div>
    </main>
  );
}
