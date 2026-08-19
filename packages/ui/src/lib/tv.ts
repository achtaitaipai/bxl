import type { CnOptions, CnReturn, TWMergeConfig } from 'tailwind-variants';
import { cnMerge, createTV, cx } from 'tailwind-variants';

export type { VariantProps } from 'tailwind-variants';
export { cx };

/**
 * What `tailwind-merge` cannot infer about this design system.
 *
 * Tailwind 4 declares scales in CSS, so the only place `--text-label` exists is
 * `styles.css` — the merger has no config to read it out of, and falls back to
 * guessing from the shape of the class name. It guesses wrong in a way that is
 * invisible until you measure it: an unknown `text-*` is taken for a *colour*,
 * so `text-label` and `text-foreground` are read as two colours and the first
 * is dropped. Every variant that set a colour silently lost its font size, and
 * the one that set none — the outline button — was the only one still wearing
 * it, which read as that one variant being too small.
 *
 * Naming the scales here fixes it once for every component, which is the whole
 * reason this module exists between them and the library.
 */
const twMergeConfig: TWMergeConfig = {
  extend: {
    classGroups: {
      // `--text-*` in styles.css. Their `--line-height` companions are part of
      // the same utility and need no entry of their own.
      'font-size': [{ text: ['display', 'h1', 'body', 'label'] }],
      // `--font-display`, the poster face. `sans` and `mono` are Tailwind's own
      // names and are already known.
      'font-family': [{ font: ['display'] }],
      // `--radius-field`, the one the docblock of this file used to name as the
      // example of what was missing.
      rounded: [{ rounded: ['field'] }],
    },
  },
};

/**
 * Single entry point for variant styling, so components never import
 * `tailwind-variants` directly — and so the merger config above reaches all of
 * them without any of them knowing it exists.
 */
export const tv = createTV({ twMergeConfig });

/** `cn`, on the same config as `tv`. */
export const cn = <T extends CnOptions>(...classes: T): CnReturn =>
  cnMerge(...classes)({ twMergeConfig });
