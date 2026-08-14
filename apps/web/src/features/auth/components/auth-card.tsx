import type { FormEvent, ReactNode } from 'react';
import { Button } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

type AuthCardProps = {
  title: string;
  description: ReactNode;
  submitLabel: string;
  pending: boolean;
  /** Server-side failure for the whole form (bad credentials, taken email...). */
  error: string | null;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  /**
   * What pressing the submit button commits to, printed just under it.
   *
   * Above `secondary` rather than below, because it qualifies the button it
   * sits under and not the other way in — and inside the form, so it is read as
   * part of the gesture rather than as a footnote about the page.
   */
  consent?: ReactNode;
  /** Rendered under the submit button — an alternative way in, not a submit. */
  secondary?: ReactNode;
  children: ReactNode;
  footer: ReactNode;
};

export function AuthCard({
  title,
  description,
  submitLabel,
  pending,
  error,
  onSubmit,
  consent,
  secondary,
  children,
  footer,
}: AuthCardProps) {
  const { t } = useTranslations();

  return (
    <main className="flex justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>

        <form
          onSubmit={onSubmit}
          className="mt-8 flex flex-col gap-5"
          noValidate
        >
          {children}

          {error && (
            <p
              role="alert"
              className="rounded-field border border-destructive px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          )}

          <Button type="submit" disabled={pending}>
            {pending ? t('common.pending') : submitLabel}
          </Button>
          {consent}
          {secondary}
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {footer}
        </p>
      </div>
    </main>
  );
}
