import { BarList, Card, ErrorText } from '@repo/ui';
import type { StatsRange } from '@repo/contract/stats';
import { useTranslations } from '@repo/i18n/react';

import { useCategoryStatsQuery } from '#/features/stats/api/get-category-stats';
import { numberFormat } from '#/features/stats/format';
import { apiErrorMessage } from '#/utils/api-error';

/** What the period's sprites were drawn as, a bar per category. */
export function CategoryCard({ days }: { days: StatsRange }) {
  const { t } = useTranslations();
  const categories = useCategoryStatsQuery(days);

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="font-mono text-label tracking-[0.16em] text-muted-foreground uppercase">
        {t('stats.categories')}
      </h2>
      {categories.isPending ? (
        <p className="text-muted-foreground">{t('common.loading')}</p>
      ) : categories.isError ? (
        <ErrorText>
          {t('stats.error', {
            message: apiErrorMessage(t, categories.error),
          })}
        </ErrorText>
      ) : (
        <BarList
          aria-label={t('stats.categoriesChart', { days })}
          data={categories.data.map(({ category, sprites }) => ({
            key: category,
            label: t(`sprite.category.${category}`),
            value: sprites,
            display: numberFormat.format(sprites),
          }))}
        />
      )}
    </Card>
  );
}
