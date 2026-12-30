import type { TranslationKey } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';

/** Words the gallery answers well, so that the way out of nothing is something. */
const IDEAS = [
  'home.searchIdea.cat',
  'home.searchIdea.flag',
  'home.searchIdea.monster',
  'home.searchIdea.food',
] satisfies TranslationKey[];

/** Under a search that found nothing: a few that do, one press away. */
export function SpriteSearchIdeas({
  onSearch,
}: {
  onSearch: (q: string) => void;
}) {
  const { t } = useTranslations();

  return (
    <p className="flex flex-wrap items-baseline gap-x-3 text-body text-muted-foreground">
      {t('home.searchTry')}
      {IDEAS.map((key) => (
        <button
          key={key}
          type="button"
          className="cursor-pointer text-foreground underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => onSearch(t(key))}
        >
          {t(key)}
        </button>
      ))}
    </p>
  );
}
