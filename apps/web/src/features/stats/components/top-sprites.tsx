import { Link } from '@tanstack/react-router';
import { Card, ErrorText, SpriteView } from '@repo/ui';
import type { StatsRange } from '@repo/contract/stats';
import { useTranslations } from '@repo/i18n/react';

import { useTopSpritesQuery } from '#/features/stats/api/get-top-sprites';
import { numberFormat } from '#/features/stats/format';
import { apiErrorMessage } from '#/utils/api-error';

/** The sprites liked most over the period, with the likes they got in it. */
export function TopSprites({ days }: { days: StatsRange }) {
  const { t } = useTranslations();
  const top = useTopSpritesQuery(days);

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="font-mono text-label tracking-[0.16em] text-muted-foreground uppercase">
        {t('stats.topSprites')}
      </h2>
      {top.isPending ? (
        <p className="text-muted-foreground">{t('common.loading')}</p>
      ) : top.isError ? (
        <ErrorText>
          {t('stats.error', { message: apiErrorMessage(t, top.error) })}
        </ErrorText>
      ) : top.data.length === 0 ? (
        <p className="text-muted-foreground">{t('stats.topSpritesEmpty')}</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {top.data.map((sprite, index) => (
            <li key={sprite.id} className="flex items-center gap-3">
              <span className="w-5 shrink-0 text-right font-mono text-label text-muted-foreground tabular-nums">
                {index + 1}
              </span>
              {/* Unlabelled: the title beside it already names it, and a
                  drawing read aloud before its own title says it twice. */}
              <SpriteView
                value={sprite.pixels}
                label=""
                className="size-8 shrink-0"
              />
              <Link
                to="/s/$slug"
                params={{ slug: sprite.slug }}
                className="min-w-0 flex-1 truncate hover:underline"
              >
                {sprite.title}
              </Link>
              <span className="shrink-0 text-label text-muted-foreground tabular-nums">
                {t(
                  sprite.likes === 1
                    ? 'stats.likesGainedOne'
                    : 'stats.likesGained',
                  { count: numberFormat.format(sprite.likes) },
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
