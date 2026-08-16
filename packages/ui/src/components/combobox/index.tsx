import type { ReactNode, RefObject } from 'react';
import { useMemo } from 'react';
import {
  Combobox as ArkCombobox,
  createListCollection,
} from '@ark-ui/react/combobox';
import { Portal } from '@ark-ui/react/portal';
import { XIcon } from 'lucide-react';

import { tv, type VariantProps } from '#lib/tv';

/**
 * The shape a suggestion has to have: something to show, and something to
 * identify it by. Anything else the caller wants on a row rides along on `T`
 * and is read back in `children`.
 */
export type ComboboxItem = { value: string; label: string };

export const comboboxVariants = tv({
  slots: {
    root: 'flex w-full flex-col gap-1.5',
    label: 'text-label font-medium tracking-[0.02em] text-foreground',
    // The border and the ring live here rather than on the input: the control
    // is what holds the icon and the clear button too, so it is the thing that
    // has to look like one field. `data-focus` is what Ark sets on it while the
    // input inside has focus — `:focus-within` would do as much, but every
    // other state in this package is read off an attribute.
    control: [
      'relative flex w-full items-center rounded-field border border-border bg-surface',
      'transition-colors',
      'data-focus:ring-2 data-focus:ring-ring data-focus:ring-offset-2 data-focus:ring-offset-background',
      'has-disabled:cursor-not-allowed has-disabled:opacity-50',
      'data-invalid:border-destructive data-invalid:data-focus:ring-destructive',
    ],
    // Never the target of a click: the input is, and it fills the control.
    icon: 'pointer-events-none absolute flex items-center text-muted-foreground',
    input: [
      'w-full min-w-0 bg-transparent text-body text-foreground placeholder:text-muted-foreground',
      // The control draws the ring for it, so the input must not draw a second.
      'outline-none',
      'disabled:cursor-not-allowed',
    ],
    clearTrigger:
      'absolute right-1 flex cursor-pointer items-center justify-center rounded-field p-1 text-muted-foreground transition-colors hover:text-foreground',
    // Whatever the caller ends the field with. Stretched on both axes of the
    // flex it stands in: `self-stretch` takes the control's full height, and
    // `items-stretch` passes it on to the button inside rather than centring it
    // at its own. A control any shorter than the field floats inside the frame
    // instead of closing it — and its own rule, if it draws one, stops short of
    // the borders it is meant to meet.
    trailing: 'flex shrink-0 items-stretch self-stretch',
    // `menu-content` is the utility `Menu` uses — same animation, same origin.
    // The width is the control's, so the popup reads as a continuation of it,
    // and the height is whatever the viewport has left.
    content: [
      'menu-content z-50 w-[var(--reference-width)] overflow-y-auto',
      'max-h-[min(20rem,var(--available-height))]',
      'border border-foreground bg-surface p-1 outline-none',
    ],
    item: [
      'flex cursor-pointer items-center gap-3 px-3 py-2 text-label font-medium tracking-[0.02em]',
      // What the keyboard *or* the pointer is on. `:hover` alone would light a
      // second row up while the keyboard sat elsewhere.
      'outline-none data-highlighted:bg-foreground data-highlighted:text-primary-foreground',
    ],
    empty: 'px-3 py-2 text-label text-muted-foreground',
  },
  variants: {
    // The control's heights are `Input`'s, so the three line up on one row. The
    // input's own padding leaves room for the icon and the clear button.
    size: {
      sm: {
        control: 'h-8',
        icon: 'left-2.5 [&_svg]:size-3.5',
        input: 'py-0 pr-8 pl-8',
        clearTrigger: '[&_svg]:size-3.5',
      },
      md: {
        control: 'h-10',
        icon: 'left-3 [&_svg]:size-4',
        input: 'py-0 pr-9 pl-9',
        clearTrigger: '[&_svg]:size-4',
      },
      lg: {
        control: 'h-12',
        icon: 'left-4 [&_svg]:size-4.5',
        input: 'py-0 pr-10 pl-10',
        clearTrigger: '[&_svg]:size-4.5',
      },
    },
    /** For a control named by its placeholder, or by the bar it sits in. */
    labelHidden: {
      true: { label: 'sr-only' },
    },
    /** Set when nothing leads the input, so the text starts at the border. */
    withoutIcon: {
      true: { input: 'pl-3' },
    },
    /**
     * Set when the caller ends the field with a control of its own.
     *
     * The clear button leaves the corner it shares its coordinates with and
     * joins the row instead — absolute at `right-1`, it would sit *under*
     * whatever was added there. In flow the two line up, and the input stops
     * reserving the width of a button that is no longer over it.
     */
    withTrailing: {
      true: { clearTrigger: 'relative right-auto', input: 'pr-2' },
    },
    /**
     * For a field that stands inside a line of running text rather than in a
     * form: no border, no ground, no height of its own — what says « this is a
     * field » is the caret in it and the words that made way for it.
     *
     * Last of the variants deliberately: it undoes what `size` set, and these
     * are merged in the order they are declared.
     *
     * The clear button goes with the frame. A bare field has no room to hold one
     * without it landing on the text, and a line that swaps itself for a field
     * has already put a way out somewhere the reader can see — see the home's
     * own bar in apps/web.
     *
     * The popup keeps a width of its own instead of the control's: the control
     * is now as wide as what has been typed into it, and three letters is not a
     * width to show suggestions at.
     */
    frameless: {
      true: {
        control: [
          'h-auto border-transparent bg-transparent',
          // The ring goes with the frame, and is replaced rather than dropped: a
          // rectangle drawn round the words is the very box this variant exists
          // to remove, and it would be up the whole time the field is open. A
          // rule under what is being typed says the same thing in the line's own
          // language — the segments beside it are underlined too, dotted.
          'data-focus:border-b-foreground data-focus:ring-0 data-focus:ring-offset-0',
        ],
        input: 'px-0 py-0',
        clearTrigger: 'hidden',
        content: 'w-auto min-w-64 max-w-[min(24rem,100vw-2rem)]',
      },
    },
    /**
     * For the field that *is* a panel — a search opened over the page, where
     * the frame around the control belongs to the dialog and the suggestions
     * are meant to continue it rather than hang under it.
     *
     * The control gives up its border and its ring: there is no box to draw,
     * the box is already there, and a second rectangle a pixel inside the first
     * is the very thing this variant exists to remove. It keeps its height, so
     * the row still reads as a field and not as a line of text.
     *
     * The popup then has to land on the panel's own sides rather than a pixel
     * inside them. Its width is the *control's*, and a control laid edge to
     * edge inside a bordered box is two pixels narrower than that box — so it
     * takes those two back and shifts a pixel left. Paired with `gutter: 0` its
     * top edge falls on the panel's bottom border, which is why it draws none
     * of its own: one rule between the field and the list, not two.
     */
    inset: {
      true: {
        control: [
          'border-transparent',
          'data-focus:ring-0 data-focus:ring-offset-0',
        ],
        // Taller than the popup a field in a form gets, because here it is not
        // a popup: it is the bottom half of the panel, and a list clipped
        // through the middle of a row is a box that looks torn rather than
        // scrolled. The viewport still has the last word.
        content: [
          'w-[calc(var(--reference-width)+2px)] -mx-px border-t-0 p-0',
          'max-h-[min(24rem,var(--available-height))]',
        ],
        // The padding moves off the list and onto the rows, so a highlighted
        // one runs the full width of the panel instead of floating four pixels
        // inside it. Level with where the leading icon sits, so the field above
        // and the drawings below start on the same line.
        item: 'px-4',
        // A status rather than a row, and set like every other label on this
        // panel: mono capitals, which is what tells it apart from the titles it
        // stands in for.
        empty: 'px-4 py-3 font-mono tracking-[0.16em] uppercase',
      },
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

/**
 * Everything Ark's own root takes — `disabled`, `invalid`, `positioning`… —
 * minus the parts this component owns, and minus the collection it builds for
 * itself. The four callbacks below are narrowed to what a caller actually wants
 * out of them: a string, and an item.
 */
export type ComboboxProps<T extends ComboboxItem> = Omit<
  ArkCombobox.RootProps<T>,
  | 'collection'
  | 'children'
  | 'onSelect'
  | 'onValueChange'
  | 'onInputValueChange'
  | 'inputBehavior'
> &
  // The two variants read off the props above them rather than being set: a
  // caller that passes `icon` or `trailing` has already said so.
  Omit<
    VariantProps<typeof comboboxVariants>,
    'withoutIcon' | 'withTrailing'
  > & {
    /**
     * The suggestions to show, already narrowed.
     *
     * This component never filters: the list it is handed is the list it
     * renders, which is what lets the caller fetch its suggestions from a
     * server rather than hold them all.
     */
    items: T[];
    /** The accessible name. Pair with `labelHidden` to keep it off the screen. */
    label: ReactNode;
    onInputValueChange?: (value: string) => void;
    /** One suggestion was chosen — by click, or by Enter on a highlighted row. */
    onSelect?: (item: T) => void;
    /** Shown in place of the list while `items` is empty. */
    emptyMessage?: ReactNode;
    /**
     * Caps what can be typed, as on a plain input — paste included.
     *
     * Forwarded because nothing else can be: everything a caller spreads
     * reaches Ark's root, which is a `<div>`, so a field with a bound has
     * nowhere to put it. A combobox whose text is a value in its own right has
     * one more reason to want it than a `<select>` ever does.
     */
    maxLength?: number;
    clearLabel?: string;
    /**
     * Where the popup is rendered, when the end of the document will not do.
     *
     * It goes to `document.body` by default, which is what keeps it clear of any
     * `overflow` the field happens to stand in. Inside a modal that is the wrong
     * end: the dialog traps the focus within its own content and treats a press
     * anywhere else as a dismissal, so a popup left on the body is one the
     * keyboard cannot reach and the pointer closes the dialog to click. Handed
     * the dialog's own element, the list lands inside both.
     */
    portalContainer?: RefObject<HTMLElement | null>;
    /** Rendered before the text, inside the control. */
    icon?: ReactNode;
    /**
     * Rendered after the text, inside the control — a submit, a scope picker.
     *
     * Inside rather than beside, because the popup is as wide as the control:
     * a button standing outside the frame makes the field narrower than the
     * panel it fills, and the list under it narrower again.
     */
    trailing?: ReactNode;
    /** A row's contents. Without one, the item's own `label`. */
    children?: (item: T) => ReactNode;
  };

export function Combobox<T extends ComboboxItem>({
  items,
  label,
  onInputValueChange,
  onSelect,
  emptyMessage,
  maxLength,
  clearLabel = 'Clear',
  portalContainer,
  icon,
  trailing,
  children,
  size,
  labelHidden,
  frameless,
  inset,
  className,
  ...props
}: ComboboxProps<T>) {
  const slots = comboboxVariants({
    size,
    labelHidden,
    frameless,
    inset,
    withoutIcon: !icon,
    withTrailing: Boolean(trailing),
  });

  // Rebuilt only when the suggestions change: Ark reads identity here, and a
  // fresh collection on every render would reset the highlighted row mid-typing.
  const collection = useMemo(
    () =>
      createListCollection({
        items,
        itemToValue: (item) => item.value,
        itemToString: (item) => item.label,
      }),
    [items],
  );

  return (
    <ArkCombobox.Root
      collection={collection}
      onInputValueChange={(details) => onInputValueChange?.(details.inputValue)}
      onValueChange={(details) => {
        const [item] = details.items;

        if (item) {
          onSelect?.(item);
        }
      }}
      // What is typed is a value in its own right, not merely a way to reach a
      // suggestion — so Enter on it means what it says rather than being refused.
      allowCustomValue
      // Explicitly `none`, which is also the default: `autohighlight` would put
      // Enter on the first row instead, and with suggestions that arrive from
      // the network that row changes under the reader between key and press.
      inputBehavior="none"
      positioning={{ placement: 'bottom-start', gutter: 4 }}
      translations={{ clearTriggerLabel: clearLabel }}
      className={slots.root({ class: className })}
      {...props}
    >
      <ArkCombobox.Label className={slots.label()}>{label}</ArkCombobox.Label>
      <ArkCombobox.Control className={slots.control()}>
        {icon && (
          <span aria-hidden className={slots.icon()}>
            {icon}
          </span>
        )}
        {/*
          `maxLength` is forwarded because nothing else can be: everything a
          caller spreads reaches Ark's root, which is a `<div>`.

          Nothing else belongs here, and `autoFocus` least of all — it is a root
          prop of Ark's own (« autofocus the input on mount »), and setting it on
          this element instead silently detaches the input from the machine: it
          keeps taking text and stops reporting any of it.
        */}
        <ArkCombobox.Input maxLength={maxLength} className={slots.input()} />
        {/*
          Ark's own `ClearTrigger` is not the part for this: it hides itself on
          `!value.length` — the *selected* item — so on a combobox whose text is
          a value in its own right, and where nothing is ever selected, it never
          appears at all. What there is to clear here is what was typed, so the
          button is shown on that instead, and clears both.

          Through `Context` rather than the `inputValue` prop, so it works the
          same whether the caller controls the field or leaves it uncontrolled.
        */}
        <ArkCombobox.Context>
          {(combobox) =>
            combobox.inputValue ? (
              <button
                type="button"
                // Out of the tab order, like Ark's: the field is one stop, and
                // Escape already clears it from the keyboard.
                tabIndex={-1}
                aria-label={clearLabel}
                title={clearLabel}
                className={slots.clearTrigger()}
                onClick={() => {
                  combobox.clearValue();
                  combobox.setInputValue('');
                  // The pointer took focus off the field to press this; typing
                  // again should not need a second click.
                  combobox.focus();
                }}
              >
                <XIcon aria-hidden="true" />
              </button>
            ) : null
          }
        </ArkCombobox.Context>
        {trailing && <span className={slots.trailing()}>{trailing}</span>}
      </ArkCombobox.Control>
      <Portal container={portalContainer}>
        <ArkCombobox.Positioner>
          <ArkCombobox.Content className={slots.content()}>
            {emptyMessage && (
              <ArkCombobox.Empty className={slots.empty()}>
                {emptyMessage}
              </ArkCombobox.Empty>
            )}
            {items.map((item) => (
              <ArkCombobox.Item
                key={item.value}
                item={item}
                className={slots.item()}
              >
                {children ? (
                  children(item)
                ) : (
                  <ArkCombobox.ItemText>{item.label}</ArkCombobox.ItemText>
                )}
              </ArkCombobox.Item>
            ))}
          </ArkCombobox.Content>
        </ArkCombobox.Positioner>
      </Portal>
    </ArkCombobox.Root>
  );
}
