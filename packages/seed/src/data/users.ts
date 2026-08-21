/** The demo accounts the seed writes. None of them can be signed into. */

/**
 * The handle is not here on purpose: it is derived from the name with
 * `handleFromName`, exactly as the sign-up hook derives one — « Alice Chuckle »
 * becoming `alice-chuckle` is a fact worth writing in one place only.
 *
 * The email is not a way in either, now that there are no passwords. It is what
 * makes `ensureUser` idempotent — `user.email` is unique, so a second
 * `pnpm db:seed` finds these rather than duplicating them — and nothing more.
 *
 * What is left is everything a profile page is empty without.
 */
export const DEMO_USERS = [
  {
    name: 'Demo',
    email: 'demo@example.com',
    bio: 'The account to open first. Everything here is made up, except the drawings.',
    links: ['https://example.com'],
  },
  {
    name: 'Alice Chuckle',
    email: 'alice@example.com',
    bio: 'Draws animals and tiles.\nEight pixels by eight, never more.',
    links: ['https://alice.example.com', 'https://example.org/alice'],
  },
  {
    name: 'Bruno Quibble',
    email: 'bruno@example.com',
    bio: 'Mostly food and symbols.',
    links: [],
  },
];
