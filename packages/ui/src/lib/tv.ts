/**
 * Single entry point for variant styling, so components never import
 * `tailwind-variants` directly.
 *
 * This is the seam where a `createTV({ twMergeConfig })` instance can later be
 * introduced — teaching `tailwind-merge` about the custom scales declared in
 * `styles.css` (e.g. `rounded-field`) — without touching a single component.
 */
export { cn, cx, tv, type VariantProps } from 'tailwind-variants';
