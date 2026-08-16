/** The demo accounts the seed signs up, and the password they all share. */

export const DEMO_PASSWORD = 'demo1234';

/**
 * The handle is not here on purpose: it is derived from the name by the sign-up
 * hook in `@repo/auth`, exactly as it would be for anyone opening an account.
 * A seed that wrote its own would be the one place the derivation is never
 * exercised — « Alice Chuckle » becoming `alice-chuckle` is a fact worth having a
 * witness for.
 *
 * What is here is everything the hook has no opinion about, and which a profile
 * page is empty without.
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
