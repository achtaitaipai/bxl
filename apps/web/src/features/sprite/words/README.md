# The Glitch word list

`predicates.txt` and `objects.txt`, copied verbatim from
[`friendly-words`](https://github.com/glitchdotcom/friendly-words) v1.3.1
(`words/`), one word per line. They are what `../random-title.ts` draws a title
from, when the die beside the title field is pressed.

Vendored rather than depended on. The npm package declares `ava` and `express`
as **runtime** dependencies — an upstream packaging mistake — so installing it
for two word lists pulls some two hundred transitive packages into every
`pnpm install`, every CI job and the Docker build. Its entry point also
re-exports all four lists off a single 45 KB `words.json`, which no bundler can
tree-shake down to the two used here.

Data, not code: nothing imports these as a module, `random-title.ts` reads them
with Vite's `?raw` and splits on newlines, so the two lists ship as themselves
and the two unused ones (`teams`, `collections`) ship not at all.

To re-sync, copy the two files out of a newer release and read its diff — the
list is curated so that no pairing of it lands on something unpleasant, which is
the whole reason to take it off the shelf rather than write one.

Upstream is MIT, `LICENSE.md` beside this file.
