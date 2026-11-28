# Security

Baxel runs in production at [baxel.art](https://baxel.art), with real accounts
behind it. A vulnerability reported in public is one that can be used before it
is fixed, so please do not open an issue or a pull request for one.

## Reporting a vulnerability

Use GitHub's private reporting:
[**Report a vulnerability**](https://github.com/achtaitaipai/bxl/security/advisories/new),
under the repository's Security tab. The report is visible to the maintainer
only, and the fix can be prepared in a private fork before anything is
disclosed.

What makes a report quick to act on:

- what an attacker gains — an account, someone else's draft, a moderator's
  rights, the server itself;
- the steps to reproduce it, against a local checkout if at all possible
  (`pnpm db:seed` gives you demo accounts to try it with) rather than against
  the live site;
- the commit you tested, since `main` is what is deployed.

This is a project maintained by one person in their spare time. Expect an
acknowledgement within a week, not within the hour, and no bounty.

## Scope

In scope: this repository's code, and the deployment it describes under
[`deploy/`](deploy/README.md) — sessions and the Google sign-in, the guest
sessions, what a draft exposes to anyone but its author, the moderator role,
the rate limiters, the link-preview renderer.

Out of scope:

- a vulnerability in a dependency with no demonstrated effect here — report it
  upstream;
- volumetric denial of service, and anything that needs sustained load against
  the live site to show;
- content on the site. A sprite that should not be there is reported from its
  own page, to the moderators, not here.

## Supported versions

Only `main`. There are no releases to backport a fix to: the fix lands on
`main` and is deployed from there.
