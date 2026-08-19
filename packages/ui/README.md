# `@repo/ui`

Shared React components, built on [Ark UI](https://ark-ui.com) primitives and styled with
[tailwind-variants](https://www.tailwind-variants.org).

Icons are drawn here, in `src/components/icons` — square caps where they read as chrome, so
they sit in the same pixel voice as the drawings they stand beside. The one place
[lucide-react](https://lucide.dev) is still used is the pixel editor's toolbar, whose
glyphs quote tools the reader knows from elsewhere. Reach for `icons` first; a rounded
stock icon next to an 8×8 drawing looks borrowed.

The package ships TypeScript source — there is no build step. Consumers import from
`@repo/ui` and add the stylesheet once, after Tailwind:

```css
@import 'tailwindcss';
@import '@repo/ui/styles.css';
```

Internal imports use the `#` alias like everywhere else (`#components/button`,
`#lib/tv`), declared as the same fallback array as the other packages in the
`imports` map of `package.json` — with one difference: the extensionless
`./src/*` entry comes first, because this package has `.tsx` files and its
consumers are bundlers, which probe extensions on the first entry and never
read the next ones. The other packages put `./src/*.ts` first instead, because
plain Node — which resolves the same way, first match only — has to load them
too. Node never imports this package, so the order is safe here.

## One folder per component

```
src/components/
  badge/
    index.tsx            the component
    badge.stories.tsx
  select/
    index.tsx
    select.stories.tsx
    ...                  helpers and sub-components, as they appear
```

The component itself is `index.tsx`, so `#components/select` keeps resolving to
it — that is the `./src/*/index.tsx` entry of the fallback array above doing its
job, and it is why the folder costs no extra barrel file. Anything the component
needs and nobody else does — a sub-component, a hook, a lookup table — is a
sibling, reached as `#components/select/select-option`. The moment a second
component needs it, it moves up to `src/lib/`.

The story keeps the component's own name rather than `index.stories.tsx`:
Storybook's sidebar and the editor's tab bar both read it.

Only what `src/index.ts` re-exports is public. A sibling file is internal to its
folder by construction — nothing outside `@repo/ui` can reach it, since the
package exports a single entry point.

## Adding a component

`turbo gen ui-component --args <name> <element> "<variants>"` writes the folder,
the component, its story and the entry in `src/index.ts` — sorted, aliased and
already wired to `tv`. It leaves every class empty on purpose; the design is the
part worth writing by hand. Without a variant spec it emits the `Field` shape
instead: `cn()`, no `tv` object, no `VariantProps`.

The component it writes renders a plain HTML element. Swap the tag for
`ark.<element>` when it needs `asChild` — the way `Button` and `Badge` do — or
reach for the Ark part the component actually is, as `Field` and `Select` do.

## Adding a scale to `styles.css`

Tailwind 4 declares scales in CSS, so `tailwind-merge` cannot read them — and an
unknown `text-*` is taken for a _colour_, not a size. A `text-label` in a base
sitting beside a `text-foreground` in a variant is then read as two colours, and
the size is silently dropped.

So a new `--text-*`, `--font-*` or `--radius-*` in `styles.css` needs its name
adding to `twMergeConfig` in `src/lib/tv.ts`, or it will not override — and
nothing will say so. That file is the only place this has to be done; every
component reaches the merger through the `tv` and `cn` it exports.

## Storybook

Components are documented and developed in Storybook, which renders them against the very
same tokens an app gets:

Storybook _is_ this package's `dev` task, so `pnpm dev` at the root starts it alongside the
apps. To run it on its own:

```sh
pnpm storybook              # from the repo root, or:
pnpm --filter @repo/ui dev
```

It serves on <http://localhost:6006>. `pnpm build-storybook` writes a static site to
`packages/ui/storybook-static`.

- Stories live in their component's folder: `src/components/button/button.stories.tsx`.
- Every story is checked by [`@storybook/addon-a11y`](https://storybook.js.org/addons/@storybook/addon-a11y);
  violations show up in the _Accessibility_ panel.
- `tags: ['autodocs']` on a story's `meta` generates its _Docs_ page from the component's
  props and variants.
