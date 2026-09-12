import { useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import {
  Combobox,
  DialogShell,
  SearchIcon,
  SpriteView,
  type ComboboxItem,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { SEARCH_MAX_LENGTH } from '@repo/contract/sprite';

import { useSpriteSuggestionsQuery } from '#/features/sprite/api/get-sprites';
import { useDebouncedValue } from '#/hooks/use-debounced-value';

/** A suggestion: what the combobox needs, plus what a row shows. */
type SpriteSuggestion = ComboboxItem & {
  pixels: string;
  /** Null for a drawing this gallery inherited, which has no author on file. */
  author: string | null;
};

type SpriteSearchDialogProps = {
  open: boolean;
  /** What the address says the feed is narrowed to — what the field opens on. */
  value: string;
  /** …and how it is told otherwise. `undefined` clears the filter. */
  onSearch: (q: string | undefined) => void;
  /** The reader is done — they validated, dismissed, or pressed Escape. */
  onClose: () => void;
};

/**
 * The feed's search, asked for over the page rather than inside its line.
 *
 * Searching is a sentence the reader composes before it means anything, and the
 * line above the wall is the one thing on screen that says where they already
 * are. So the question is asked over it: the sentence stays put and legible
 * behind the backdrop, and the query only reaches the address once — when it is
 * validated. A field that wrote the URL on every pause would be narrowing a feed
 * nobody can see, and would leave the reader who changed their mind with a
 * filter they never asked for.
 *
 * That single commit is what this component is really made of. There is no
 * two-way agreement to keep with the URL any more, no flush on the way out and
 * no debounce racing a route change: `typed` is local until it is committed,
 * and the address is written once, by the commit. The debounce that remains
 * serves the suggestions alone, which are a read.
 *
 * Picking a suggestion is a commit too: the reader who points at a title has
 * said what they are looking for, and filling the field only to make them press
 * the button beside it was a second click asking the same question. It still
 * searches rather than navigates — the wall behind narrows to that title, and
 * going to a drawing is what the wall is for.
 *
 * It is one column and not a card with a list under it. The rule this keeps: a
 * dialog is a box, and nothing may hang outside it. The suggestions are the
 * bottom of the same box — see the `inset` variant in `@repo/ui`, which is what
 * lands them on these borders rather than a pixel inside them.
 *
 * It navigates nothing itself: `q` is a search param and the route owns those —
 * the same contract `SpriteFeedBar` keeps.
 */
export function SpriteSearchDialog({
  open,
  value,
  onSearch,
  onClose,
}: SpriteSearchDialogProps) {
  const { t } = useTranslations();
  // The dialog's own box, wanted for the two things that have to be pointed at
  // something inside it: where the suggestions are rendered, and what takes the
  // focus on the way in.
  const content = useRef<HTMLDivElement>(null);

  return (
    <DialogShell
      open={open}
      onOpenChange={({ open }) => !open && onClose()}
      // Named rather than left to « the first thing that can take focus », which
      // is the way out up in the title row. Opening a search on its close button
      // would cost a Tab before a word could be typed, and this dialog exists to
      // be typed into.
      initialFocusEl={() => content.current?.querySelector('input') ?? null}
      // Held above the middle rather than centred: the list of suggestions grows
      // downward out of the field, and a box centred on an empty field would
      // walk up the screen as the answers came in.
      align="top"
      size="xl"
      height="auto"
      // The plate is what the suggestions portal into, so a click on one is not
      // read as a click outside the dialog.
      contentRef={content}
      title={t('home.searchTitle')}
      closeLabel={t('home.searchClose')}
    >
      {/* Mounted with the dialog rather than kept behind it, so the field opens
          on the query in force every time — the state below needs no effect to
          resynchronise, it simply has never existed before now. It is also what
          keeps the suggestions of a search from being refetched while nobody is
          asking, and what guarantees the ref above is populated by the time the
          form reads it. */}
      {open && (
        <SpriteSearchForm
          value={value}
          onSearch={onSearch}
          onClose={onClose}
          portalContainer={content}
        />
      )}
    </DialogShell>
  );
}

/**
 * The field itself, and the one gesture that commits it.
 *
 * Separate from the dialog around it because that is what lets `typed` start
 * from `value` on a plain `useState`: hooks cannot be written under the `open`
 * guard, and a component mounted by it starts fresh each time by construction.
 */
function SpriteSearchForm({
  value,
  onSearch,
  onClose,
  portalContainer,
}: {
  value: string;
  onSearch: (q: string | undefined) => void;
  onClose: () => void;
  portalContainer: RefObject<HTMLElement | null>;
}) {
  const { t } = useTranslations();
  const [typed, setTyped] = useState(value);
  // For the suggestions and nothing else now: what reaches the address is what
  // was submitted, so the pause no longer stands between the reader and the URL.
  const settled = useDebouncedValue(typed.trim());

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
        // Null for an inherited drawing, and the row renders without a byline
        // rather than with an invented one — see `toSpriteItem` in `@repo/api`.
        author: sprite.author?.name ?? null,
      })) ?? [],
    [suggestions.data],
  );

  const commit = (q: string) => {
    // Absent rather than empty, so a field submitted blank leaves no `q=`
    // behind — and clears the one that was there.
    onSearch(q.trim() || undefined);
    onClose();
  };

  return (
    // A form rather than a click handler, so Enter in the field commits without
    // being wired to. Ark leaves that key alone unless a row is highlighted —
    // picking a suggestion prevents the default to say the press was spent on
    // the list — so an Enter on a row commits once, through `onSelect`, and
    // never also submits.
    <form
      onSubmit={(event) => {
        event.preventDefault();
        commit(typed);
      }}
    >
      <Combobox
        items={items}
        label={t('home.searchLabel')}
        labelHidden
        placeholder={t('home.searchPlaceholder')}
        clearLabel={t('home.searchClear')}
        // The field is the panel: no frame of its own, and a list that lands on
        // the dialog's borders rather than a pixel inside them.
        inset
        size="lg"
        icon={<SearchIcon className="size-4" />}
        // Inside the frame rather than beside it — a button standing outside
        // would make the field narrower than the box, and the list narrower
        // again. Its own left rule is the only thing dividing them.
        trailing={
          <button
            type="submit"
            className="flex cursor-pointer items-center border-l border-border px-4 font-mono text-label tracking-[0.16em] text-foreground uppercase transition-colors outline-none hover:bg-foreground hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            {t('home.searchSubmit')}
          </button>
        }
        // Only once the answer is in. Held against the debounced query rather
        // than the typed one, and against the flight: « no suggestion » on
        // a field that has not been asked yet is a wrong answer, and the reader
        // reads it in the pause between two letters.
        emptyMessage={
          settled && !suggestions.isFetching
            ? t('home.searchNoSuggestion')
            : undefined
        }
        // The popup belongs inside the dialog: left to its own layer it lands at
        // the end of the document, where the focus trap cannot reach it and a
        // click on a row reads as a press outside — dismissing the very dialog
        // it was opened from.
        portalContainer={portalContainer}
        // No gutter, so the list's top edge falls on the dialog's bottom border
        // and the two share one rule. `inset` draws none of its own for it.
        //
        // …and no overflow padding either. Ark keeps eight pixels of the
        // viewport clear by default, which a list exactly as wide as its field
        // cannot honour — on a phone the panel is the whole width of the
        // screen, and a popup that cannot fit inside that margin is pushed
        // sideways until it hangs off the other edge instead. Here the two
        // edges are the same edges, so there is nothing to keep clear.
        positioning={{
          placement: 'bottom-start',
          gutter: 0,
          overflowPadding: 0,
        }}
        // What the contract already refuses, refused before the trip.
        maxLength={SEARCH_MAX_LENGTH}
        inputValue={typed}
        onInputValueChange={setTyped}
        // The title rather than `typed`: by the time Ark reports the pick, the
        // field's state still holds the letters that led to it.
        onSelect={(item) => commit(item.label)}
      >
        {(item) => (
          <>
            {/* Big enough to be a drawing rather than a bullet: this is a
                search over pictures, and the picture is how a reader knows the
                one they meant. On a plate of its own, which is what keeps it
                legible when the row inverts under the keyboard — the specimen
                stays pinned to white while everything around it goes to ink. */}
            <SpriteView
              value={item.pixels}
              label=""
              className="size-10 shrink-0 border border-border bg-surface p-0.5"
            />
            <span className="min-w-0 flex-1 truncate text-sm">
              {item.label}
            </span>
            {/* The byline, in the mono capitals a date is set in on the fiche.
                Muted at rest; the descendant selector is what lifts it back off
                an inverted row, where `text-muted-foreground` on ink is the one
                pairing in this file that does not clear its contrast.

                Capped rather than held whole: this is the row's second answer,
                and on a narrow screen a reader with a long name would otherwise
                take every pixel from the title they came for. */}
            <span className="min-w-0 max-w-[40%] truncate font-mono text-label tracking-[0.12em] text-muted-foreground uppercase [[data-highlighted]_&]:text-primary-foreground">
              {/* Resolved here rather than in the memo above, which `t` would
                  have to be a dependency of — and a `t` that changes identity is
                  exactly what that memo exists to keep out of the collection. */}
              {item.author ?? t('sprite.card.bylineUnknown')}
            </span>
          </>
        )}
      </Combobox>
    </form>
  );
}
