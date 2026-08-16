import { useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import {
  Combobox,
  Dialog,
  DialogBackdrop,
  DialogCloseTrigger,
  DialogContent,
  DialogPortal,
  DialogPositioner,
  DialogTitle,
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
  author: string;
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
 * no debounce racing a route change: `typed` is local until the form is
 * submitted, and the address is written once, by the submit. The debounce that
 * remains serves the suggestions alone, which are a read.
 *
 * A suggestion is a completion rather than a destination — picking one puts its
 * title in the field and leaves the reader on the same gesture, free to validate
 * or keep typing. Going to a drawing is what the wall behind is for.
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
    <Dialog
      open={open}
      onOpenChange={({ open }) => !open && onClose()}
      // Named rather than left to « the first thing that can take focus », which
      // is the way out up in the title row. Opening a search on its close button
      // would cost a Tab before a word could be typed, and this dialog exists to
      // be typed into.
      initialFocusEl={() => content.current?.querySelector('input') ?? null}
    >
      <DialogPortal>
        <DialogBackdrop className="fixed inset-0 z-50 bg-foreground/50" />
        {/* Held above the middle rather than centred: the list of suggestions
            grows downward out of the field, and a box centred on an empty field
            would walk up the screen as the answers came in. */}
        <DialogPositioner className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]">
          <DialogContent
            ref={content}
            className="flex w-full max-w-xl flex-col border border-foreground bg-surface outline-none"
          >
            {/* A label over a list, in the mono capitals the fiche names
                everything in — not the poster face. `--font-display` is the one
                display line a screen is allowed, and on this screen that line is
                the wall behind the backdrop, not the chrome in front of it.

                The way out lives up here, beside it, and not under the field:
                the suggestions drop out of the field and would cover anything
                standing below it. */}
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-foreground px-4 py-3">
              <DialogTitle className="font-mono text-label tracking-[0.16em] uppercase">
                {t('home.searchTitle')}
              </DialogTitle>
              <DialogCloseTrigger
                aria-label={t('home.searchClose')}
                title={t('home.searchClose')}
                className="cursor-pointer px-1 text-lg leading-none text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span aria-hidden>×</span>
              </DialogCloseTrigger>
            </div>

            {/* Mounted with the dialog rather than kept behind it, so the field
                opens on the query in force every time — the state below needs no
                effect to resynchronise, it simply has never existed before now.
                It is also what keeps the suggestions of a search from being
                refetched while nobody is asking. */}
            {open && (
              <SpriteSearchForm
                value={value}
                onSearch={onSearch}
                onClose={onClose}
                portalContainer={content}
              />
            )}
          </DialogContent>
        </DialogPositioner>
      </DialogPortal>
    </Dialog>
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
        author: sprite.author.name,
      })) ?? [],
    [suggestions.data],
  );

  return (
    // A form rather than a click handler, so Enter in the field commits without
    // being wired to. Ark leaves that key alone unless a row is highlighted —
    // picking a suggestion prevents the default to say the press was spent on
    // the list — so the Enter that fills the field never also submits it, and
    // the reader always validates a query they have seen.
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // Absent rather than empty, so a field submitted blank leaves no `q=`
        // behind — and clears the one that was there.
        onSearch(typed.trim() || undefined);
        onClose();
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
        icon={<SearchIcon />}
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
        // than the typed one, and against the flight: « aucune suggestion » on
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
        positioning={{ placement: 'bottom-start', gutter: 0 }}
        // What the contract already refuses, refused before the trip.
        maxLength={SEARCH_MAX_LENGTH}
        inputValue={typed}
        onInputValueChange={setTyped}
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
              {item.author}
            </span>
          </>
        )}
      </Combobox>
    </form>
  );
}

const SearchIcon = () => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="square"
    className="size-4"
  >
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);
