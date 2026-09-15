import { NAME_ADJECTIVES, resolveGuestName } from '@repo/auth';
import { handleFromName } from '@repo/contract/profile';
import { db } from '@repo/db';
import { userProfile } from '@repo/db/schema';
import { createTranslator, DEFAULT_LOCALE } from '@repo/i18n';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { createUser } from '#tests/helpers/db';

/**
 * `resolveGuestName` lives in `@repo/auth` and is exercised here, for the reason
 * `guest-link.test.ts` gives: this is the only suite with a database, and which
 * name a guest lands on is a question about the addresses already held.
 *
 * Expectations are built through the same key rather than written out, so the
 * wording stays in `@repo/i18n`.
 */
const t = createTranslator(DEFAULT_LOCALE);

/** The address a guest named after `adjective` would be read at. */
function guestHandle(adjective: string): string {
  return handleFromName(t('auth.guest.name', { adjective })) ?? '';
}

/** Somebody already read at `handle` — whoever they are. */
async function holding(handle: string) {
  const holder = await createUser();

  await db
    .update(userProfile)
    .set({ handle })
    .where(eq(userProfile.userId, holder.id));
}

describe('the name a guest is given', () => {
  it('is an adjective in front of the guest wording, with no number', async () => {
    const name = await resolveGuestName({ t });

    expect(NAME_ADJECTIVES.map(guestHandle)).toContain(handleFromName(name));
  });

  it('is one nobody holds yet', async () => {
    const [left, ...held] = NAME_ADJECTIVES;
    for (const adjective of held) await holding(guestHandle(adjective));

    const name = await resolveGuestName({ t });

    expect(handleFromName(name)).toBe(guestHandle(left));
  });

  it('is numbered once every adjective is held', async () => {
    for (const adjective of NAME_ADJECTIVES) {
      await holding(guestHandle(adjective));
    }

    const name = await resolveGuestName({ t });

    // `resolveName`'s answer to any collision — the last resort here, not the
    // rule.
    expect(
      NAME_ADJECTIVES.map((adjective) => `${guestHandle(adjective)}-2`),
    ).toContain(handleFromName(name));
  });
});
