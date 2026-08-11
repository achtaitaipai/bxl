# `@repo/eslint-config`

Shared ESLint flat configs.

- `@repo/eslint-config/base` — every package: typescript-eslint, turbo, prettier.
- `@repo/eslint-config/react-internal` — React packages and apps, on top of base.

## Typed linting

The base config runs typescript-eslint's `recommendedTypeChecked`, so a lint
run builds a program. `projectService` resolves each file through the nearest
`tsconfig.json` and there is nothing to wire per package — but a file that no
tsconfig `include`s is a parse error rather than a silent skip, which is the
intended behaviour: it means `check-types` was not covering it either.

Two consequences worth knowing:

- **Order matters.** Anything type-aware must be configured _before_ the
  `disableTypeChecked` block that exempts plain JS, and a config that spreads
  `tseslint.configs.recommended` after the type-checked preset silently resets
  the rules the two share. `react-internal` deliberately adds only React on top
  of base for that reason.
- **Thenables are checked.** `no-floating-promises` runs with
  `checkThenables: true`, because a drizzle query builder is a thenable and not
  a `Promise` — the default would walk past a dropped query.

Severity is left alone: rules report as `error`, so the editor and a bare
`eslint .` agree with CI. The `--max-warnings 0` in each package's `lint` script
is the backstop for the few rules that are warnings.
