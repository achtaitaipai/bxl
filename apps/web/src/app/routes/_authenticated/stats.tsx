import { createFileRoute, notFound } from '@tanstack/react-router';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';
import { UnderlineTab } from '@repo/ui';
import { USER_ROLE_MODERATOR } from '@repo/contract/moderation';
import {
  DEFAULT_STATS_RANGE,
  STATS_RANGES,
  statsRange,
  type StatsRange,
} from '@repo/contract/stats';
import { z } from 'zod';

import { categoryStatsQueryOptions } from '#/features/stats/api/get-category-stats';
import { dailyStatsQueryOptions } from '#/features/stats/api/get-daily-stats';
import { referrerStatsQueryOptions } from '#/features/stats/api/get-referrer-stats';
import { statsTotalsQueryOptions } from '#/features/stats/api/get-stats-totals';
import { topSpritesQueryOptions } from '#/features/stats/api/get-top-sprites';
import { StatsScreen } from '#/features/stats/components/stats-screen';
import { StatsTotals } from '#/features/stats/components/stats-totals';
import { pageTitle } from '#/utils/document-title';

// Optional, like the profile's tab: the default range is what an address that
// says nothing means, and `.catch` turns a range the page does not offer into
// that default rather than an error.
const searchInput = z.object({
  days: statsRange.optional().catch(undefined),
});

export const Route = createFileRoute('/_authenticated/stats')({
  validateSearch: searchInput,
  // Not found rather than a redirect: to anybody but a moderator the page does
  // not exist, and saying where else to go would say that it does. The role is
  // read off the cached session and may be five minutes stale — the server reads
  // it off the row, and refuses the queries for itself.
  beforeLoad: ({ context }) => {
    if (context.session.user.role !== USER_ROLE_MODERATOR) throw notFound();
  },
  loaderDeps: ({ search }) => ({ days: search.days ?? DEFAULT_STATS_RANGE }),
  // All five at once rather than as each card mounts: the range-keyed
  // cards render under the daily one, and would otherwise wait for it.
  loader: ({ context: { queryClient }, deps: { days } }) => {
    void queryClient.prefetchQuery(statsTotalsQueryOptions());
    void queryClient.prefetchQuery(dailyStatsQueryOptions(days));
    void queryClient.prefetchQuery(categoryStatsQueryOptions(days));
    void queryClient.prefetchQuery(topSpritesQueryOptions(days));
    void queryClient.prefetchQuery(referrerStatsQueryOptions(days));
  },
  head: () => ({ meta: pageTitle(t('stats.title')) }),
  component: Stats,
});

function Stats() {
  const { t } = useTranslations();
  const { days = DEFAULT_STATS_RANGE } = Route.useSearch();

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-8">
      <h1 className="mb-6 font-display text-h1">{t('stats.title')}</h1>
      <StatsTotals />
      {/* One row, above everything it scopes: the cards below read the same
          range, so their numbers always agree. */}
      <ul className="mb-6 flex flex-wrap gap-2">
        {STATS_RANGES.map((range) => (
          <RangeLink key={range} range={range} current={days} />
        ))}
      </ul>
      <StatsScreen days={days} />
    </main>
  );
}

function RangeLink({
  range,
  current,
}: {
  range: StatsRange;
  current: StatsRange;
}) {
  const { t } = useTranslations();
  const selected = range === current;

  return (
    <li>
      <UnderlineTab voice="mono" current={selected} asChild>
        <Route.Link
          search={{
            days: range === DEFAULT_STATS_RANGE ? undefined : range,
          }}
          aria-current={selected ? 'page' : undefined}
        >
          {t('stats.range', { days: range })}
        </Route.Link>
      </UnderlineTab>
    </li>
  );
}
