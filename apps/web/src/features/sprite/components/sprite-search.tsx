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
  /** The reader is done with the field — Escape, or Enter on what they typed. */
  onClose: () => void;
  className?: string;
};

/**
 * The feed's search field.
 *
 * It has no frame and no width of its own: it is mounted in the place the feed's
 * own line of state has just vacated, and it takes exactly the room the words
 * typed into it need — so what follows in the line starts right after the caret.
 * See `SpriteFeedBar`, which owns both halves of that swap.
 *
 * An input cannot size itself to its value, so the width comes from a twin of
 * the text: the same string, laid in the same grid cell, left invisible. The
 * placeholder stands in for it while nothing has been typed, which is what gives
 * an empty field something to be clicked on.
 *
 * The field is typed into far faster than an address should change, so the two
 * are kept a debounce apart: the input is local state, and what it settles on is
 * what reaches the URL — which is then the single source of truth for both the
 * feed and the suggestions.
 *
 * It takes the query and a callback rather than navigating itself: a feature may
 * not reach into `app/`, and the route is where every other search param of this
 * page is written.
 */
export function SpriteSearch({
  value,
  onSearch,
  onClose,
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

  // What the field is on and where to say it, held where the cleanup below can
  // still read them: there is no render left at that point to read them from,
  // and `onSearch` is written inline by the route, so a dependency on it would
  // make that cleanup run on every render instead of on the way out.
  const latest = useRef({ typed, onSearch });
  latest.current = { typed, onSearch };

  // The field leaves the screen faster than a debounce settles: Escape, Enter
  // and the button in the line above all unmount it outright, and the pending
  // timer is cleared with it. « fantome » followed straight away by Enter would
  // reach nothing, leaving a closed field, an address without a `q` and a feed
  // showing everything. So going out flushes what the pause would have said.
  useEffect(
    () => () => {
      const last = latest.current.typed.trim();

      if (last !== agreed.current) latest.current.onSearch(last || undefined);
    },
    [],
  );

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
    <span
      // The invisible twin, and the width it hands the field. It is the only
      // thing in the flow — the field is laid over it — because an `<input>`
      // carries an intrinsic width of about twenty characters that no `w-full`
      // takes away, and a field sized by that would draw its rule a good inch
      // past the last letter typed.
      //
      // `whitespace-pre` rather than the default, so a trailing space is a space
      // and the caret does not sit a character to the left of where the text ends.
      data-value={typed || t('home.searchPlaceholder')}
      className={`relative inline-block max-w-full after:invisible after:block after:text-body after:whitespace-pre after:content-[attr(data-value)] ${className ?? ''}`}
      onKeyDown={(event) => {
        // Escape is the combobox's own first, and the line only ever sees the
        // ones it had no use for: the popup dismisses on a document listener in
        // the *capture* phase, which stops the event before it can reach either
        // the field or this. Not a `defaultPrevented` check — the input's keymap
        // sets that on every Escape it handles, open popup or not, so the guard
        // that used to stand here made the key dead rather than conditional.
        if (event.key === 'Escape') onClose();
        // Enter on what was typed rather than on a highlighted suggestion. That
        // one is Ark's — it puts the row's title in the field and prevents the
        // default to say so — and closing on it would unmount the field before
        // the pick it just made could be read back out of it.
        if (event.key === 'Enter' && !event.defaultPrevented && typed.trim()) {
          // Taken out of the browser's hands as well as the machine's: closing
          // puts the focus on the button that opened the field, and the press
          // that is still going on would land on it as a click — reopening what
          // this line has just put away.
          event.preventDefault();
          onClose();
        }
      }}
    >
      <Combobox
        items={items}
        label={t('home.searchLabel')}
        labelHidden
        size="sm"
        // No border, no ground, no height of its own: the line it stands in is
        // what the reader sees, and the caret is what says it is a field.
        frameless
        // Ark's own root prop — it exists because it was asked for, so it is
        // ready to be typed into.
        autoFocus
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
        inputValue={typed}
        onInputValueChange={setTyped}
        className="absolute inset-0 w-full min-w-0"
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
    </span>
  );
}
