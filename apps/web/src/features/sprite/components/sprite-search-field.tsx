import { useEffect, useRef, useState } from 'react';
import { CloseIcon, SearchIcon, Tooltip, cx, inputVariants } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { SEARCH_MAX_LENGTH, normalizeSearch } from '@repo/contract/sprite';

/** Long enough not to search every letter, short enough not to be waited on. */
const PAUSE_MS = 300;

type SpriteSearchFieldProps = {
  /** The query in force, read off the address. */
  value: string;
  /** `undefined` clears the search. */
  onSearch: (q: string | undefined) => void;
  /** For the field that has just been asked for — see the sidebar's rail. */
  autoFocus?: boolean;
  className?: string;
};

/**
 * The search: a field that is always there, and a wall that follows it.
 *
 * What is typed reaches the address on a pause, so the drawings themselves are
 * the suggestions — there is nothing to open, to validate or to dismiss. Enter
 * only skips the pause.
 *
 * Two parties write the query, this field and everything else that moves the
 * address: « back », « clear the filters », an idea picked under an empty search.
 * `sent` is what tells them apart. An address that comes back with what was sent
 * from here is an echo, and must not overwrite the letters typed since; anything
 * else is news, and the field takes it.
 */
export function SpriteSearchField({
  value,
  onSearch,
  autoFocus,
  className,
}: SpriteSearchFieldProps) {
  const { t } = useTranslations();
  const [typed, setTyped] = useState(value);
  const [sent, setSent] = useState(value);
  const [seen, setSeen] = useState(value);

  if (value !== seen) {
    setSeen(value);
    if (value !== sent) {
      setSent(value);
      setTyped(value);
    }
  }

  // The route hands over a new function at every render, and a pause has to
  // survive those: it is measured from the last letter, not from the last paint.
  const search = useRef(onSearch);
  useEffect(() => {
    search.current = onSearch;
  });

  const query = normalizeSearch(typed);
  useEffect(() => {
    if (query === sent) return;
    const timer = setTimeout(() => {
      setSent(query);
      search.current(query || undefined);
    }, PAUSE_MS);
    return () => clearTimeout(timer);
  }, [query, sent]);

  return (
    <form
      role="search"
      className={cx(
        inputVariants({ size: 'sm' }),
        'items-stretch px-0 focus-within:ring-2 focus-within:ring-ring',
        className,
      )}
      onSubmit={(event) => {
        event.preventDefault();
        if (query !== sent) {
          setSent(query);
          onSearch(query || undefined);
        }
        // Puts a phone's keyboard away, which was covering the answer.
        event.currentTarget.querySelector('input')?.blur();
      }}
    >
      <label className="flex min-w-0 flex-1 cursor-text items-center gap-2 pl-2.5">
        <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
        <span className="sr-only">{t('home.searchLabel')}</span>
        <input
          type="search"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          placeholder={t('home.searchPlaceholder')}
          maxLength={SEARCH_MAX_LENGTH}
          enterKeyHint="search"
          autoComplete="off"
          // Only where the reader has just pressed « search », and the field is
          // what they asked for.
          autoFocus={autoFocus}
          // The browser's own cross goes: it is not drawn everywhere, and the
          // one below is.
          className="h-full w-full min-w-0 bg-transparent outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
        />
      </label>
      {typed && (
        <Tooltip label={t('home.searchClear')}>
          <button
            type="button"
            aria-label={t('home.searchClear')}
            onClick={(event) => {
              setTyped('');
              setSent('');
              onSearch(undefined);
              // Clearing is most often the first half of searching again.
              event.currentTarget
                .closest('form')
                ?.querySelector('input')
                ?.focus();
            }}
            className="flex shrink-0 cursor-pointer items-center px-2 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <CloseIcon className="size-4" />
          </button>
        </Tooltip>
      )}
    </form>
  );
}
