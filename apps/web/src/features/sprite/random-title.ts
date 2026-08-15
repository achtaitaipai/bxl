import objectList from '#/features/sprite/words/objects.txt?raw';
import predicateList from '#/features/sprite/words/predicates.txt?raw';

// Split once, at module load: this file is only ever pulled in by the screen
// that needs a name, and that screen asks for one the moment it renders.
const predicates = words(predicateList);
const objects = words(objectList);

/**
 * A name for a drawing that has none yet — « fluffy-aardvark », in the shape
 * Glitch gives its projects.
 *
 * An empty title is the one field an author has to fill in before anything can
 * happen, and the least interesting: it stands between somebody who came here
 * to draw and the artboard. A suggestion turns that into something to accept or
 * to overwrite, and the drawing is what they came for either way.
 *
 * The words are `friendly-words`, the Glitch list — a vocabulary picked so that
 * no pairing of it lands on something unpleasant, which is the whole reason to
 * take a list off the shelf rather than write one. English, unlike every other
 * word on this site: it is a name here, not wording, and the author renames it
 * in whatever language they please. Nothing of it is in `@repo/i18n` for that
 * reason — a locale has nothing to say about a name nobody translated.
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
