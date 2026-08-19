import type { KeyboardEvent } from 'react';
import { useRef } from 'react';

/**
 * Both axes, because the two groups that use this are laid out differently and
 * neither reads as one direction: the toolbar is a row, and the palette is a
 * row that wraps to two on a phone. Someone pressing Down on a deck of colours
 * means « the next one », and there is no second dimension to disappoint them
 * with.
 */
const STEPS: Record<string, number | undefined> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/**
 * The keyboard half of a radiogroup: one tab stop for a group that is one
 * choice, and the arrows moving within it.
 *
 * Written once because the editor has two of these — the tools and the
 * palette — and they sit one row apart. An arrow that wrapped in one and
 * stopped in the other would be a difference nobody chose, and nothing but the
 * hand on the keyboard would catch it.
 *
 * Selecting also *moves focus*, which is what makes it a radiogroup rather than
 * a list of buttons: the arrows change the value, and the value is where the
 * focus is. The caller marks each option with `data-value` so this can find the
 * one to focus; it does not own the markup, only the moving.
 *
 * Not Ark's `RadioGroup`, deliberately. That one is built on real
 * `<input type="radio">` elements, so the thing carrying `role="radio"` and
 * `aria-checked` is a hidden input and the thing on screen is a `<label>`. Both
 * groups here style their selection *from* `aria-checked`, so that what a
 * screen reader is told and what the eye is shown cannot drift apart — and that
 * only holds while the two are the same element.
 */
export function useRovingRadio<T extends string | number>(
  values: readonly T[],
  value: T,
  onChange: (next: T) => void,
) {
  const groupRef = useRef<HTMLDivElement>(null);

  const select = (next: T) => {
    onChange(next);
    groupRef.current
      ?.querySelector<HTMLElement>(`[data-value="${next}"]`)
      ?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = STEPS[event.key];

    if (!step) return;

    // Or the arrows scroll the page under the group as well as moving in it.
    event.preventDefault();

    const current = values.indexOf(value);
    const next = values[(current + step + values.length) % values.length];

    select(next ?? value);
  };

  return { groupRef, select, onKeyDown };
}
