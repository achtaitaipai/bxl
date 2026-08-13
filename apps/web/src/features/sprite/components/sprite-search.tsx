import { useEffect, useMemo, useRef, useState } from 'react';
import { Combobox, SpriteView, type ComboboxItem } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { SEARCH_MAX_LENGTH } from '@repo/contract/sprite';

import { useSpriteSuggestionsQuery } from '#/features/sprite/api/get-sprites';
import { useDebouncedValue } from '#/hooks/use-debounced-value';

/** A suggestion: what the combobox needs, plus what a row shows. */
type SpriteSuggestion = ComboboxItem & {
  pixels: string;
  author: string;
};

type SpriteSearchProps = {
  /** What the address says the feed is narrowed to. */
  value: string;
  /** …and how it is told otherwise. `undefined` clears the filter. */
  onSearch: (q: string | undefined) => void;
  className?: string;
};

const SearchIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="square"
  >
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

/**
 * The feed's search field.
 *
 * The field is typed into far faster than an address should change, so the two
 * are kept a debounce apart: the input is local state, and what it settles on
 * is what reaches the URL — which is then the single source of truth for both
 * the feed and the suggestions.
 *
 * It takes the query and a callback rather than navigating itself: a feature
 * may not reach into `app/`, and the route is where every other search param of
 * this page is written.
 */
export function SpriteSearch({
  value,
  onSearch,
  className,
}: SpriteSearchProps) {
  const { t } = useTranslations();
  const [typed, setTyped] = useState(value);
  const settled = useDebouncedValue(typed.trim());

  // The last query the two sides agreed on, and which of them said it.
  //
  // Comparing `settled` against `value` directly would not do: the address is a
  // debounce behind the field, so mid-word the two always differ, and the
  // effect below would answer a stale URL by putting the reader's cursor back
  // three letters. This says instead « that value has already made the trip »,
  // whichever way it went — so each side only ever reacts to the other.
  const agreed = useRef(value);

  // The field settled on something new: the address follows.
  useEffect(() => {
    if (settled === agreed.current) return;

    agreed.current = settled;
    // Absent rather than empty, so a cleared field leaves no `q=` behind.
    onSearch(settled || undefined);
  }, [settled, onSearch]);

  // The address moved on its own — a shared link, or the back button walking
  // off a search: the field follows.
  useEffect(() => {
    if (value === agreed.current) return;

    agreed.current = value;
    setTyped(value);
  }, [value]);

  const suggestions = useSpriteSuggestionsQuery(settled);
  // Held across renders rather than rebuilt on each one: `Combobox` keys its
  // collection on this array's identity, and the field re-renders on every
  // keystroke — so a fresh array here is exactly what would undo the memo over
  // there, and reset the highlighted row under the arrow keys.
  const items = useMemo<SpriteSuggestion[]>(
    () =>
      suggestions.data?.items.map((sprite) => ({
        // The address rather than the id: a suggestion is a sprite the reader
        // can already name, and this is the name it goes by.
        value: sprite.slug,
        label: sprite.title,
        pixels: sprite.pixels,
        author: sprite.author.name,
      })) ?? [],
    [suggestions.data],
  );

  return (
    <Combobox
      items={items}
      label={t('home.searchLabel')}
      labelHidden
      size="sm"
      placeholder={t('home.searchPlaceholder')}
      clearLabel={t('home.searchClear')}
      // Only once there is something to have suggested, and only once the
      // answer to it is in: while the field is empty the popup has nothing to
      // say, and « aucune suggestion » over a query still in flight announces a
      // failure that has not happened yet. The first search of a session is the
      // one that would show it — from the second letter on, `keepPreviousData`
      // leaves the previous suggestions up and the list is never empty.
      emptyMessage={
        settled && !suggestions.isFetching
          ? t('home.searchNoSuggestion')
          : undefined
      }
      // What the contract already refuses, refused before the trip: a longer
      // query would come back dropped by the route's `validateSearch`, and the
      // effect above would read that empty address as the reader having cleared
      // the field — emptying it under them mid-sentence.
      maxLength={SEARCH_MAX_LENGTH}
      icon={<SearchIcon />}
      inputValue={typed}
      onInputValueChange={setTyped}
      className={className}
    >
      {(item) => (
        <>
          <SpriteView
            value={item.pixels}
            label=""
            className="size-6 shrink-0 border border-border"
          />
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          <span className="shrink-0 truncate text-muted-foreground">
            {item.author}
          </span>
        </>
      )}
    </Combobox>
  );
}
