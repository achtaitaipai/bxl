import type { ErrorComponentProps } from '@tanstack/react-router';
import { Link, useRouter } from '@tanstack/react-router';
import { Button, MessageScreen } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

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
