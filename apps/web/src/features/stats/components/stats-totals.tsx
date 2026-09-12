import { ErrorText } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useStatsTotalsQuery } from '#/features/stats/api/get-stats-totals';
import { apiErrorMessage } from '#/utils/api-error';
import { numberFormat } from '#/features/stats/format';

const TOTALS = [
  { key: 'accounts', label: 'stats.totalAccounts' },
  { key: 'sprites', label: 'stats.sprites' },
  { key: 'likes', label: 'stats.likes' },
] as const;

/**
 * The three numbers since the first row, above the range rather than under it:
 * the range does not scope them, and a figure sitting below a filter reads as
 * one it filters.
 */
export function StatsTotals() {
  const { t } = useTranslations();
  const totals = useStatsTotalsQuery();

  return (
    <section className="mb-8">
      <h2 className="mb-3 font-mono text-label tracking-[0.16em] text-muted-foreground uppercase">
        {t('stats.allTime')}
      </h2>
      {totals.isPending ? (
        <p className="text-muted-foreground">{t('common.loading')}</p>
      ) : totals.isError ? (
        <ErrorText>
          {t('stats.error', { message: apiErrorMessage(t, totals.error) })}
        </ErrorText>
      ) : (
        <dl className="grid grid-cols-3 gap-4">
          {TOTALS.map(({ key, label }) => (
            <div key={key} className="flex min-w-0 flex-col-reverse gap-1">
              <dt className="truncate text-label text-muted-foreground">
                {t(label)}
              </dt>
              <dd className="text-h1 font-semibold">
                {numberFormat.format(totals.data[key])}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
