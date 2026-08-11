# `@repo/typescript-config`

Shared `tsconfig` bases. There is no `src/` and nothing to import — a consumer
`extends` one of the JSON files by path.

- `@repo/typescript-config/base.json` — every Node and isomorphic package:
  `strict`, `noUncheckedIndexedAccess`, `moduleResolution: bundler`, `noEmit`.
- `@repo/typescript-config/react-library.json` — base plus `jsx: react-jsx`.
  Used by `@repo/ui`.

```json
{ "extends": "@repo/typescript-config/base.json" }
```

`noEmit` is set here rather than per package because nothing in this repo emits:
the packages ship TypeScript source, and the one build that exists — `apps/server`
with tsdown — does its own transpiling. `tsc` is only ever run as
`pnpm check-types`.

`apps/web` is the deliberate exception: it does not extend these, because a Vite
app needs `types: ["vite/client"]` and the bundler-mode flags that come with the
template. Keep its `tsconfig.json` standalone rather than folding a third base in
here for a single consumer.
