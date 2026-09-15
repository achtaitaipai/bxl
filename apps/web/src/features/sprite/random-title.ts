import objectList from '#/features/sprite/words/objects.txt?raw';
import predicateList from '#/features/sprite/words/predicates.txt?raw';

// Split once, at module load: this file is fetched by the die's first press —
// see `RandomTitleButton` — and every press after it reads the same arrays.
const predicates = words(predicateList);
const objects = words(objectList);

/**
 * A name for a drawing, drawn when its author asks — « fluffy-aardvark », in
 * the shape Glitch gives its projects.
 *
 * A title is the one field an author has to fill in before anything can
 * happen, and the least interesting: it stands between somebody who came here
 * to draw and the drawing. The field opens empty, and the die beside it is this
 * — one press, and the question is answered for them.
 *
 * The words are `friendly-words`, the Glitch list — a vocabulary picked so that
 * no pairing of it lands on something unpleasant, which is the whole reason to
 * take a list off the shelf rather than write one. It is a name here rather
 * than wording, and the author renames it in whatever language they please —
 * which is why nothing of it is in `@repo/i18n`: a locale has nothing to say
 * about a name nobody translated.
 *
 * The two lists are vendored beside this file rather than installed —
 * `words/README.md` says why, and why they are read as text.
 */
export function randomSpriteTitle(): string {
  return `${pick(predicates)}-${pick(objects)}`;
}

function words(list: string): string[] {
  // One word per line, and `filter` for the trailing newline one of the two
  // files has and the other has not.
  return list.split('\n').filter(Boolean);
}

function pick(list: string[]): string {
  // The fallback is unreachable — the two lists are 1450 and 3064 words long —
  // and it is here rather than a `!` because that would be the same claim made
  // where nothing can check it. A missing half reads as a shorter name.
  return list[Math.floor(Math.random() * list.length)] ?? '';
}
