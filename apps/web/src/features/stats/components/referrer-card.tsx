import { BarList, Card, ErrorText } from '@repo/ui';
import type { StatsRange } from '@repo/contract/stats';
import { useTranslations } from '@repo/i18n/react';

import { useReferrerStatsQuery } from '#/features/stats/api/get-referrer-stats';
import { numberFormat } from '#/features/stats/format';
import { apiErrorMessage } from '#/utils/api-error';

/**
 * The sites the period's visitors followed a link from, busiest first. Hosts
 * as text rather than links: anybody can put one on this list, and a moderator
 * should not be one click away from wherever they chose.
 */
export function ReferrerCard({ days }: { days: StatsRange }) {
  const { t } = useTranslations();
  const referrers = useReferrerStatsQuery(days);

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="font-mono text-label tracking-[0.16em] text-muted-foreground uppercase">
        {t('stats.referrers')}
      </h2>
      {referrers.isPending ? (
        <p className="text-muted-foreground">{t('common.loading')}</p>
      ) : referrers.isError ? (
        <ErrorText>
          {t('stats.error', {
            message: apiErrorMessage(t, referrers.error),
          })}
        </ErrorText>
      ) : referrers.data.total === 0 ? (
        <p className="text-muted-foreground">{t('stats.referrersEmpty')}</p>
      ) : (
        <BarList
          aria-label={t('stats.referrersChart', { days })}
          data={[
            ...referrers.data.hosts.map(({ host, arrivals }) => ({
              key: host,
              label: host,
              value: arrivals,
              display: numberFormat.format(arrivals),
            })),
            // Keyed on a string no host can be: hosts carry no spaces.
            ...(referrers.data.others > 0
              ? [
                  {
                    key: 'other sites',
                    label: t('stats.referrersOthers'),
                    value: referrers.data.others,
                    display: numberFormat.format(referrers.data.others),
                  },
                ]
              : []),
          ]}
        />
      )}
    </Card>
  );
}
