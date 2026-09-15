import { db } from '@repo/db';
import { userProfile } from '@repo/db/schema';
import {
  HANDLE_MAX_LENGTH,
  handleFromName,
  NAME_MAX_LENGTH,
  randomAvatarSeed,
} from '@repo/contract/profile';
import { fold } from '@repo/contract/slug';
import type { TranslateFn } from '@repo/i18n';
import { logger } from '@repo/logger';
import { APIError } from 'better-auth/api';
import { eq, inArray, like } from 'drizzle-orm';

import { capitalise, NAME_ADJECTIVES } from '#random-name';

/**
 * Everything a brand-new account needs before anyone can be pointed at it: a
 * name nobody else holds, and the profile row that turns it into an address.
 *
 * Here rather than in `@repo/api` for the reason `#link-account` gives: `api`
 * sits above `auth` in the dependency graph, and Better Auth calls both of these
 * from inside its own sign-up request. So they reach for `@repo/db` directly.
 *
 * It runs for guests too — the anonymous plugin opens a real `user` row, and a
 * guest's sprites carry a byline like anyone else's, so the profile that byline
 * links to has to exist. That row is cascaded away when the plugin deletes the
 * guest on account linking, and the account it linked to already has its own.
 *
 * Every name arriving here is one this code drew rather than one somebody
 * typed: an adjective in front of `auth.guest.name` for a guest, `randomName()`
 * for everyone else. That is what lets `resolveName` below have a single answer
 * to a collision.
 */

/**
 * Whether an address is already somebody's.
 *
 * One SELECT rather than a branch on `user_profile_handle_unique`: catching the
 * violation would mean matching the driver's `UNIQUE constraint failed` string,
 * which is exactly what a reader must never be shown. The index stays as the
 * backstop for two sign-ups racing, where it fails as a 500 — loud, and rare
 * enough to be worth the loudness.
 */
async function handleIsTaken(handle: string): Promise<boolean> {
  const [row] = await db
    .select({ userId: userProfile.userId })
    .from(userProfile)
    .where(eq(userProfile.handle, handle))
    .limit(1);

  return Boolean(row);
}

/**
 * Every address already claimed under a stem, read in one query.
 *
 * The numbering below asks « is `cobalt-newt-2` free », then `cobalt-newt-3`:
 * one SELECT each would be up to ten thousand round trips inside a sign-up
 * request. They all start with the same folded stem, so one `LIKE` brings back
 * the whole family and the loop walks a set in memory. A handle is `[a-z0-9-]`
 * by construction — see `HANDLE_PATTERN` — so the prefix carries no `%` or `_`
 * of its own and needs no escaping.
 */
async function handlesUnder(prefix: string): Promise<Set<string>> {
  const rows = await db
    .select({ handle: userProfile.handle })
    .from(userProfile)
    .where(like(userProfile.handle, `${prefix}%`));

  return new Set(rows.map((row) => row.handle));
}

/**
 * How wide the ` <n>` a drawn name may grow before the name gives up room for
 * it. Four digits is ten thousand accounts under one pair of words, which is
 * well past the point where the loop below stops being a sensible answer.
 *
 * It is the same five characters in either alphabet: ` 9999` in the name,
 * `-9999` once folded.
 */
const SUFFIX_BUDGET = ' 9999'.length;

/**
 * The stem a number is hung off, short enough in both alphabets to keep it.
 *
 * `NAME_MAX_LENGTH` is the field's bound and the easy half. The fold has one of
 * its own — `handleFromName` truncates at `HANDLE_MAX_LENGTH` — and a stem that
 * already fills it would have the suffix cut back off on the way to a handle:
 * every candidate would fold to the address that was taken in the first place,
 * and the loop below would ask ten thousand times before saying so.
 *
 * Trimmed one character at a time rather than sliced to a computed length,
 * because folding is not length-preserving: « œ » comes back as two letters.
 */
function numberableStem(name: string): string {
  let stem = name.slice(0, NAME_MAX_LENGTH - SUFFIX_BUDGET).trim();

  while (
    fold(stem, HANDLE_MAX_LENGTH).length >
    HANDLE_MAX_LENGTH - SUFFIX_BUDGET
  ) {
    stem = stem.slice(0, -1).trim();
  }

  return stem;
}

/**
 * The name a new account actually gets, and the site's one answer to « that one
 * is taken »: **number it**.
 *
 * There used to be two answers, because there used to be two kinds of name. A
 * guest was numbered — they never typed anything, the name is `auth.guest.name`
 * and the same string for all of them, so there was nobody to refuse and nobody
 * to ask. Somebody signing up was refused in the field, with a sentence, because
 * the name was theirs and it was the one thing they had chosen.
 *
 * Nobody chooses a name at creation any more. Google is the only door and it is
 * not asked for a display name at all — see `randomName` in `#random-name` for
 * why — so every name arriving here is one this code drew, guest or not, and
 * there is nothing to refuse. « Cobalt Newt » is numbered by this loop, and so
 * is a guest once every adjective is held — `resolveGuestName` below is why
 * that is the exception for them rather than the rule.
 *
 * The refusal did not disappear; it moved to where it still means something.
 * `updateProfile` in `@repo/api` throws `CONFLICT` on a rename, synchronously,
 * in a form, about a name the reader typed a moment ago — which is the only
 * place a person can answer it.
 *
 * The `for` loop rather than a count of existing names: the numbers are freed
 * when a guest signs up and the row is cascaded away, so counting would keep
 * proposing one already back in use.
 */
export async function resolveName({
  name,
  t,
}: {
  name: string;
  t: TranslateFn;
}): Promise<string> {
  const handle = handleFromName(name);

  // Unreachable from either caller: a drawn name is two words of `[a-z]`, and
  // so is a guest's — an adjective and `auth.guest.name`. It stands as the
  // backstop for the day one of those stops being true — a wording change, or a
  // word added to the lists without running `random-name.test.ts`.
  if (!handle) {
    throw new APIError('UNPROCESSABLE_ENTITY', {
      message: t('error.profile.nameUnaddressable'),
    });
  }

  if (!(await handleIsTaken(handle))) return name;

  const stem = numberableStem(name);
  const taken = await handlesUnder(fold(stem, HANDLE_MAX_LENGTH));

  for (let next = 2; next < 10_000; next += 1) {
    const candidate = `${stem} ${next}`;
    const candidateHandle = handleFromName(candidate);

    // Null on a candidate that folds onto a reserved word, which is a number to
    // skip rather than a reason to stop.
    if (candidateHandle && !taken.has(candidateHandle)) return candidate;
  }

  throw new APIError('UNPROCESSABLE_ENTITY', {
    message: t('error.profile.nameTaken'),
  });
}

/**
 * A guest's name: one of the adjectives in front of `auth.guest.name` —
 * « Sleepy Guest » — picked among the ones no address holds yet.
 *
 * It used to be `auth.guest.name` alone, numbered by `resolveName` like any
 * collision, and the number was the trouble: `Guest 312` reads as a count of
 * something and counts nothing, the numbers being freed when a guest signs up
 * and handed out again. An adjective says « a guest » and nothing more.
 *
 * Picked among the free ones rather than drawn and then checked: sixty-four is
 * few enough that a blind draw would collide once a handful of guests exist,
 * and every collision would bring the number back. The sixty-four addresses are
 * known before asking, so one `IN` reads which of them are taken.
 *
 * The number is still there for the day all sixty-four are held at once — a
 * guest row lives until it signs up, so they can be. This then hands a random
 * one of them to `resolveName`, and « Sleepy Guest 2 » it is.
 */
export async function resolveGuestName({
  t,
}: {
  t: TranslateFn;
}): Promise<string> {
  const candidates = NAME_ADJECTIVES.map((adjective) => {
    const name = t('auth.guest.name', { adjective: capitalise(adjective) });

    return { name, handle: handleFromName(name) };
  });

  const rows = await db
    .select({ handle: userProfile.handle })
    .from(userProfile)
    .where(
      inArray(
        userProfile.handle,
        candidates.flatMap(({ handle }) => (handle ? [handle] : [])),
      ),
    );
  const taken = new Set(rows.map((row) => row.handle));

  const free = candidates.filter(
    ({ handle }) => handle !== null && !taken.has(handle),
  );
  const chosen = randomOf(free);

  if (chosen) return chosen.name;

  // The empty name is unreachable — the list is sixty-four long — and fails in
  // `resolveName` as unaddressable rather than as a crash inside a sign-up.
  return resolveName({ name: randomOf(candidates)?.name ?? '', t });
}

function randomOf<T>(items: readonly T[]): T | undefined {
  return items[Math.floor(Math.random() * items.length)];
}

/**
 * The profile row itself, written once the account exists.
 *
 * The handle is derived rather than passed in: `resolveName` above has already
 * made sure this name folds to a free address, and re-deriving here is what
 * keeps the two from ever being written out of step.
 */
export async function createProfile({
  userId,
  name,
  t,
}: {
  userId: string;
  name: string;
  t: TranslateFn;
}): Promise<void> {
  const handle = handleFromName(name);

  if (!handle) {
    throw new APIError('UNPROCESSABLE_ENTITY', {
      message: t('error.profile.nameUnaddressable'),
    });
  }

  await db.insert(userProfile).values({
    userId,
    handle,
    // Minted once and never derived again: see `AVATAR_SEED_MAX` in
    // `@repo/contract/profile` for why the drawing must not follow the name.
    avatarSeed: randomAvatarSeed(),
  });

  logger.info({ userId, handle }, 'Profile created for a new account');
}
