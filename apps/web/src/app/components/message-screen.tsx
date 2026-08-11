import type { ReactNode } from 'react';
import type { ErrorComponentProps } from '@tanstack/react-router';
import { Link, useRouter } from '@tanstack/react-router';
import { Button } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

type MessageScreenProps = {
  title: string;
  description: string;
  /** Rendered in a row under the description — buttons or links. */
  actions?: ReactNode;
  /** Anything between the description and the actions. */
  children?: ReactNode;
};

/**
 * A whole page that says one thing: not found, failed, nothing here.
 *
 * Same width and heading scale as the ordinary pages on purpose — a 404 that
 * drops the layout reads as if the visitor left the app. It does claim the
 * whole height the shell leaves it, though: there is nothing to scroll to, so
 * a few words hanging under the header would just look truncated.
 */
export function MessageScreen({
  title,
  description,
  actions,
  children,
}: MessageScreenProps) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-10 text-center">
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      {children}
      {actions && (
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {actions}
        </div>
      )}
    </main>
  );
}

/** The router's `defaultNotFoundComponent`: an URL that matches nothing. */
export function NotFoundScreen() {
  const { t } = useTranslations();

  return (
    <MessageScreen
      title={t('notFound.title')}
      description={t('notFound.description')}
      actions={<BackHomeButton />}
    />
  );
}

/** The router's `defaultErrorComponent`: a throw in a render or a loader. */
export function ErrorScreen({ error }: ErrorComponentProps) {
  const router = useRouter();
  const { t } = useTranslations();

  return (
    <MessageScreen
      title={t('appError.title')}
      description={t('appError.description')}
      actions={
        <>
          {/* `reset()` alone would only clear the boundary; invalidating also
              re-runs the loaders that failed. */}
          <Button onClick={() => void router.invalidate()}>
            {t('appError.retry')}
          </Button>
          <BackHomeButton />
        </>
      }
    >
      {/* The wording above is all a visitor can act on. The message itself is
          untranslated and often internal, so it stays a dev-only affordance —
          Vite prunes the branch from the production bundle. */}
      {/* `DEV` is a constant Vite substitutes at build time, not something read
          from the environment, so turbo has no cache key to declare for it. */}
      {/* eslint-disable-next-line turbo/no-undeclared-env-vars */}
      {import.meta.env.DEV && (
        <pre className="mt-6 overflow-x-auto rounded-field bg-muted p-3 text-left text-xs text-muted-foreground">
          {error.message}
        </pre>
      )}
    </MessageScreen>
  );
}

function BackHomeButton() {
  const { t } = useTranslations();

  return (
    <Button variant="outline" asChild>
      {/* The index route validates its search, so the link has to say it
          carries none. */}
      <Link to="/" search={{}}>
        {t('common.backHome')}
      </Link>
    </Button>
  );
}
