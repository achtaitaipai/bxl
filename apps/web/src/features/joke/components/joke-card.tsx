import type { ReactNode } from 'react';
import type { JokeListItem } from '@repo/api';
import { Badge } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { CATEGORY_KEYS } from '#/features/joke/constants';
import { LikeButton } from '#/features/joke/components/like-button';

// Built once: `Intl.DateTimeFormat` is expensive to instantiate per render.
const dateFormatter = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' });

type JokeCardProps = {
  joke: JokeListItem;
  /** Drilled down to the like button — see the note on its own prop. */
  isSignedIn: boolean;
  /** Owner-only controls, rendered under the joke when provided. */
  actions?: ReactNode;
};

export function JokeCard({ joke, isSignedIn, actions }: JokeCardProps) {
  const { t } = useTranslations();

  return (
    <article className="rounded-field border border-border p-5">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg leading-tight font-semibold">{joke.title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('joke.card.byline', {
              author: joke.author.name,
              // `createdAt` arrives as an ISO string — see the joke service.
              date: dateFormatter.format(new Date(joke.createdAt)),
            })}
          </p>
        </div>
        <Badge className="shrink-0">{t(CATEGORY_KEYS[joke.category])}</Badge>
      </header>

      <p className="mt-3 text-sm leading-relaxed whitespace-pre-wrap">
        {joke.content}
      </p>

      <footer className="mt-4 flex items-center gap-2">
        <LikeButton
          jokeId={joke.id}
          likeCount={joke.likeCount}
          likedByMe={joke.likedByMe}
          isSignedIn={isSignedIn}
        />
        {actions && (
          <div className="ml-auto flex items-center gap-2">{actions}</div>
        )}
      </footer>
    </article>
  );
}
