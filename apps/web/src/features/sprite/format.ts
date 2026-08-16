// Built once: `Intl.DateTimeFormat` is expensive to instantiate per render, and
// the feed renders twenty bylines at a time.
const dateFormatter = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' });

/**
 * The publication date of a sprite, as the byline shows it.
 *
 * Shared by the card and the page a slug leads to, so the same sprite is not
 * dated two different ways depending on how the reader got to it. The value
 * arrives as an ISO string — see the sprite service on why it is not a `Date`.
 */
export function formatSpriteDate(createdAt: string): string {
  return dateFormatter.format(new Date(createdAt));
}
