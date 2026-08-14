import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import type { SpriteListItem } from '@repo/api';
import { AvatarView, Badge, SpriteView } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { SPRITE_DRAFT } from '@repo/contract/sprite';

import { CATEGORY_KEYS } from '#/features/sprite/constants';
import { formatSpriteDate } from '#/features/sprite/format';
import { LikeButton } from '#/features/sprite/components/like-button';
import type { BackTo } from '#/hooks/use-back-to';

type SpriteCardProps = {
  sprite: SpriteListItem;
  /** Drilled down to the like button — see the note on its own prop. */
  isSignedIn: boolean;
  /** The page this row is read on — see the same prop on `SpriteTile`. */
  from?: BackTo;
  /** Owner-only controls, rendered under the sprite when provided. */
  actions?: ReactNode;
};

export function SpriteCard({
  sprite,
  isSignedIn,
  from,
  actions,
}: SpriteCardProps) {
  const { t } = useTranslations();

  // Only ever true in « mes sprites »: the feed is served published sprites and
  // nothing else, and a stranger's draft is a 404 rather than a card.
  const isDraft = sprite.status === SPRITE_DRAFT;

  return (
    <article className="rounded-field border border-border p-5">
      <header className="flex items-start gap-4">
        {/* A thumbnail rather than the full width: eight pixels blown up to a
            column is a blur, and the feed reads as a list of drawings this way. */}
        <SpriteView
          value={sprite.pixels}
          label={sprite.title}
          className="w-24 shrink-0"
        />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight font-semibold">
            {/* The title is the way in, and the address below is the same
                destination written out — that is what a slug is for. */}
            <Link
              to="/$slug"
              params={{ slug: sprite.slug }}
              state={{ from }}
              className="hover:underline"
            >
              {sprite.title}
            </Link>
          </h2>
          <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
            {t('sprite.card.slug', { slug: sprite.slug })}
          </p>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <AvatarView
              pixels={sprite.author.avatar.pixels}
              seed={sprite.author.avatar.seed}
              label=""
              className="size-4 shrink-0"
            />
            {/* The whole byline is the link, date included, rather than the name
                alone: two adjacent targets a few pixels apart is a tap nobody
                lands. An author with no profile row keeps the same sentence as
                plain text — see `spriteColumns` in `@repo/api` for how that
                happens at all. */}
            {sprite.author.handle ? (
              <Link
                to="/u/$handle"
                params={{ handle: sprite.author.handle }}
                search={{}}
                className="truncate hover:text-foreground hover:underline"
              >
                {t('sprite.card.byline', {
                  author: sprite.author.name,
                  date: formatSpriteDate(sprite.createdAt),
                })}
              </Link>
            ) : (
              <span className="truncate">
                {t('sprite.card.byline', {
                  author: sprite.author.name,
                  date: formatSpriteDate(sprite.createdAt),
                })}
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {/* Outlined beside the filled category: this is where the author is
              told what they are looking at, not an alarm. */}
          {isDraft && (
            <Badge variant="outline">{t('sprite.status.draft')}</Badge>
          )}
          <Badge>{t(CATEGORY_KEYS[sprite.category])}</Badge>
        </div>
      </header>

      <footer className="mt-4 flex items-center gap-2">
        {/* A drawing nobody can reach is a drawing nobody can vote on — the
            server refuses a like on a draft, and this is what keeps its own
            author from being the one who meets that refusal. */}
        {!isDraft && (
          <LikeButton
            spriteId={sprite.id}
            likeCount={sprite.likeCount}
            likedByMe={sprite.likedByMe}
            isSignedIn={isSignedIn}
          />
        )}
        {actions && (
          <div className="ml-auto flex items-center gap-2">{actions}</div>
        )}
      </footer>
    </article>
  );
}
