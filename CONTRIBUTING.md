# Contributing

Thanks for looking. Baxel is a small project with one maintainer, so the most
useful thing a contribution can be is small and self-explanatory.

## Before you write code

- **A bug** — open an issue with what you did, what you expected and what
  happened. A fix can come along in the same pull request.
- **A feature, or a change in behaviour** — open an issue first. The gallery is
  opinionated on purpose (8×8, ten colours, no two published sprites alike) and
  an idea is cheaper to turn down than a finished branch.
- **A vulnerability** — not here. See [`SECURITY.md`](SECURITY.md).

## Getting it running

The [README](README.md#getting-started) covers it: Node ≥ 22.12, pnpm 11,
`cp .env.example .env`, migrate, seed, `pnpm dev`. Nothing to install besides —
the database is a file.

One thing a fresh clone does need is a Google OAuth client, since Google is the
only way into an account; `.env.example` says how to create one. Neither test
tier needs it: `pnpm test:e2e` signs in against an OIDC server of its own.

## The conventions

[`AGENTS.md`](AGENTS.md) is the repository guide, written for coding agents and
just as true for people: the layout, the dependency order between packages,
where business logic and wording belong, the `#` import alias. Each package
then documents itself in its own `README.md`. The short version:

- Scaffold with `pnpm gen` rather than by copying a neighbouring file.
- User-facing wording goes in `@repo/i18n`, never inline in a component.
- Comments explain _why_, not _what_ — match the density of the ones around
  you.
- A committed migration is append-only. Add a new one; never edit one in place.

## Before you open a pull request

CI runs these, and so should you:

```sh
pnpm format:check
pnpm lint
pnpm check-types
pnpm test
pnpm test:e2e
```

Commits follow [Conventional Commits](https://www.conventionalcommits.org) —
`feat:`, `fix:`, `chore:`, with the package as scope where there is one
(`feat(ui): …`). Keep a pull request to one concern; two unrelated fixes are
two pull requests.

## Licence

By contributing you agree that your contribution is released under the
[MIT licence](LICENSE) that covers the rest of the code.
