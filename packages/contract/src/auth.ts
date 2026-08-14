import { z } from 'zod';

// The name is the identity — unique, and the address a profile is read at is
// derived from it. `#profile` is where that rule lives, and this file borrows
// it so the sign-up form refuses on the spot what the sign-up hook would
// refuse a round trip later.
import { profileNameInput } from '#profile';

/**
 * Better Auth's own floor, restated so it is enforced rather than assumed:
 * `packages/auth` feeds it back to `emailAndPassword.minPasswordLength`, and
 * the sign-up form validates against the same number.
 */
export const MIN_PASSWORD_LENGTH = 8;

/**
 * Better Auth's own ceiling, restated for the same reason as the floor above:
 * left implicit, the form happily accepts a passphrase the server then refuses,
 * and the refusal arrives in English from a library rather than from a field.
 */
export const MAX_PASSWORD_LENGTH = 128;

// Better Auth owns the /api/auth/* transport, so these never reach a tRPC
// procedure — they exist so the browser can validate before the round-trip.
export const signInInput = z.object({
  email: z.email(),
  password: z.string().min(1),
});

export const signUpInput = z.object({
  name: profileNameInput,
  email: z.email(),
  password: z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
});

export type SignInInput = z.infer<typeof signInInput>;
export type SignUpInput = z.infer<typeof signUpInput>;
