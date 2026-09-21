import { BarChart, Card, ErrorText, cn } from '@repo/ui';
import type { StatsRange } from '@repo/contract/stats';
import { useTranslations } from '@repo/i18n/react';

import { useDailyStatsQuery } from '#/features/stats/api/get-daily-stats';
import { CategoryCard } from '#/features/stats/components/category-card';
import { ReferrerCard } from '#/features/stats/components/referrer-card';
import { TopSprites } from '#/features/stats/components/top-sprites';
import { dayLabel, numberFormat, percentFormat } from '#/features/stats/format';
import { apiErrorMessage } from '#/utils/api-error';

/**
 * Visits first: every other number here is a share of them. « Visits » rather
 * than « visitors », because a browser is counted once per day it comes and
 * a range adds the days up — nothing here could tell a regular's thirty days
 * from thirty people. Authors beside
 * sprites, the two answers to « how much was drawn » — by how many hands.
 */
const METRICS = [
  { key: 'visits', label: 'stats.visits' },
  { key: 'accounts', label: 'stats.accounts' },
  { key: 'sprites', label: 'stats.sprites' },
  { key: 'authors', label: 'stats.authors' },
  { key: 'likes', label: 'stats.likes' },
] as const;

/** Everything the range scopes: the daily cards, the categories, the top list. */
export function StatsScreen({ days }: { days: StatsRange }) {
  const { t } = useTranslations();
  const stats = useDailyStatsQuery(days);

  if (stats.isPending) {
    return <p className="text-muted-foreground">{t('common.loading')}</p>;
  }

  if (stats.isError) {
    return (
      <ErrorText>
        {t('stats.error', { message: apiErrorMessage(t, stats.error) })}
      </ErrorText>
    );
  }

  const { entries, authors } = stats.data;
  const first = entries[0];
  const last = entries.at(-1);
  const sum = (key: Exclude<keyof (typeof entries)[number], 'day'>) =>
    entries.reduce((total, entry) => total + entry[key], 0);
  // What the conversion rate divides by: the browsers counted for the first
  // time within the range. `visits` holds a regular once per day they came, so
  // dividing by it would weigh most the readers least likely to sign up.
  const newVisitors = sum('visits') - sum('returningVisits');

  return (
    <div
      className={cn(
        'flex flex-col gap-4 transition-opacity',
        // The previous range, held while the next one loads.
        stats.isPlaceholderData && 'opacity-60',
      )}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {METRICS.map(({ key, label }) => {
          // Authors are counted over the range by the server: adding up the
          // days would count somebody once per day they published.
          const total = key === 'authors' ? authors : sum(key);
          const isVisits = key === 'visits';

          return (
            <Card key={key} className="flex flex-col gap-4">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-mono text-label tracking-[0.16em] text-muted-foreground uppercase">
                  {t(label)}
                </h2>
                <span className="text-label text-muted-foreground">
                  {t('stats.today', {
                    count: numberFormat.format(last?.[key] ?? 0),
                  })}
                </span>
              </div>
              <p className="flex flex-wrap items-baseline gap-x-3">
                <span className="text-h1 font-semibold">
                  {numberFormat.format(total)}
                </span>
                {/* Over the same period, and only once there is something to
                    divide by — the visit counter starts on the day it ships,
                    so a range reaching further back overstates this. */}
                {key === 'accounts' && newVisitors > 0 ? (
                  <span className="text-label text-muted-foreground">
                    {t('stats.conversion', {
                      rate: percentFormat.format(total / newVisitors),
                    })}
                  </span>
                ) : null}
              </p>
              <BarChart
                label={t('stats.chart', { metric: t(label), days })}
                axis={
                  first && last
                    ? [dayLabel(first.day), dayLabel(last.day)]
                    : undefined
                }
                legend={
                  isVisits
                    ? [t('stats.newVisitors'), t('stats.returningVisitors')]
                    : undefined
                }
                data={entries.map((entry) => ({
                  key: entry.day,
                  value: entry[key],
                  share: isVisits ? entry.returningVisits : undefined,
                  label: isVisits
                    ? t('stats.barVisits', {
                        day: dayLabel(entry.day),
                        count: numberFormat.format(entry.visits),
                        returning: numberFormat.format(entry.returningVisits),
                      })
                    : t('stats.bar', {
                        day: dayLabel(entry.day),
                        count: numberFormat.format(entry[key]),
                      }),
                }))}
              />
            </Card>
          );
        })}
        <CategoryCard days={days} />
      </div>
      <ReferrerCard days={days} />
      <TopSprites days={days} />
      <p className="text-label text-muted-foreground">{t('stats.utc')}</p>
    </div>
  );
}
