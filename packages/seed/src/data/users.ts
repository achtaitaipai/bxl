/** The demo accounts the seed signs up, and the password they all share. */

export const DEMO_PASSWORD = 'demo1234';

/**
 * The handle is not here on purpose: it is derived from the name by the sign-up
 * hook in `@repo/auth`, exactly as it would be for anyone opening an account.
 * A seed that wrote its own would be the one place the derivation is never
 * exercised — « Démo » becoming `demo` is a fact worth having a witness for.
 *
 * What is here is everything the hook has no opinion about, and which a profile
 * page is empty without.
 */
export const DEMO_USERS = [
  {
    name: 'Démo',
    email: 'demo@example.com',
    bio: "Le compte à ouvrir en premier. Tout ce qu'il y a ici est faux, sauf les dessins.",
    links: ['https://example.com'],
  },
  {
    name: 'Alice Rirette',
    email: 'alice@example.com',
    bio: 'Dessine des animaux et des tuiles.\nHuit pixels sur huit, jamais plus.',
    links: ['https://alice.example.com', 'https://example.org/alice'],
  },
  {
    name: 'Bruno Calembour',
    email: 'bruno@example.com',
    bio: 'Surtout de la nourriture et des symboles.',
    links: [],
  },
];
