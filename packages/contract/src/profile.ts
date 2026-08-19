import { z } from 'zod';

import { fold } from '#slug';

/**
 * A profile is the public face of an account: the name it is known by, a few
 * lines about itself, a handful of links, and a sprite for an avatar.
 *
 * There is one name, and it is the identity. It is written as prose — « Alice
 * Chuckle », capitals and accents and a space — and the address it is read at is
 * that name folded: `/u/alice-chuckle`. Nobody types the second one; it follows
 * the first, and two accounts may not fold to the same address, which is what
 * makes the name unique.
 *
 * Two consequences worth stating plainly, because both are deliberate:
 *
 *   - **Uniqueness is on the fold, not on the spelling.** « Alice Chuckle » and
 *     « alice  chuckle » are the same name, and the second is refused. So is a
 *     name whose only difference is an accent — one address, one account.
 *   - **Renaming moves the address.** Every link already handed out to the old
 *     one stops working. That is the price of a single field, and it was chosen
 *     over carrying a separate handle nobody would have understood was theirs.
 */

export const HANDLE_MIN_LENGTH = 3;

/**
 * Short enough to sit in a byline beside a date without wrapping, and to be read
 * back off a screen by whoever is typing it into a browser. Nothing in the
 * database needs the bound — it is a product decision, and this is where a
 * product decision about an input lives.
 */
export const HANDLE_MAX_LENGTH = 24;

/**
 * `[a-z0-9]` with single hyphens allowed inside — the alphabet `fold` in
 * `@repo/contract/slug` produces, which is not a coincidence: a handle offered
 * to someone who has not chosen one is their display name folded, and the two
 * have to agree on what is spellable or the offer would be refused by this very
 * schema.
 *
 * No leading or trailing hyphen, so `-charles-` and `charles` are not two
 * neighbouring addresses telling readers apart by a character they cannot see.
 */
const HANDLE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Handles the router needs to keep for itself.
 *
 * Small on purpose: profiles live under `/u/`, so a handle can never shadow a
 * route the way a sprite slug could. What is left is the handful of words that
 * would read as an official account rather than as a person, plus the two
 * strings a bug produces — a link to `/u/undefined` should 404 rather than reach
 * whoever was quick enough to claim it.
 */
export const RESERVED_HANDLES = [
  'admin',
  'baxel',
  'moderation',
  'null',
  'root',
  'support',
  'undefined',
] as const;

/**
 * An address arriving from the outside — the `<handle>` of `/u/<handle>`.
 *
 * Never typed into a form: nothing on the site offers a handle field any more.
 * This is what the route validates a URL segment with, so a forged or truncated
 * one falls away here rather than reaching a query. Lowercased rather than
 * refused, so a link somebody capitalised on its way through a chat still opens.
 */
export const handleInput = z
  .string()
  .trim()
  .toLowerCase()
  .min(HANDLE_MIN_LENGTH)
  .max(HANDLE_MAX_LENGTH)
  .regex(HANDLE_PATTERN);

/**
 * The address a name is read at, before anything checks whether it is free.
 *
 * The single source of that derivation, and it has three callers on both sides
 * of the wire: `@repo/auth` mints a profile with it at sign-up, `@repo/api`
 * re-derives it on every rename, and the browser shows the reader what their
 * address is about to become while they type.
 *
 * `null` when the name folds away to nothing — emoji, or a script `fold` strips
 * whole — or to fewer than three characters. Such a name has no address, which
 * is why `profileNameInput` below refuses it outright rather than leaving each
 * caller to invent a fallback.
 */
export function handleFromName(name: string): string | null {
  const folded = fold(name, HANDLE_MAX_LENGTH);

  if (folded.length < HANDLE_MIN_LENGTH) return null;

  return HANDLE_PATTERN.test(folded) &&
    !RESERVED_HANDLES.includes(folded as (typeof RESERVED_HANDLES)[number])
    ? folded
    : null;
}

/**
 * The one name field there is: what the reader is called, and — folded — where
 * they are read.
 *
 * The bound is a product decision: the name is written once and shown
 * everywhere — the byline under every sprite, the profile header, the account
 * menu — and one long enough to break those layouts would have arrived through
 * a form that never said so. It is `HANDLE_MAX_LENGTH` exactly, which is the
 * same decision read from the other end: the address is the name folded, so a
 * name allowed to run past what an address can hold would be one whose tail
 * nothing ever shows.
 *
 * The refinement is the interesting half. A name has to survive `fold` into
 * something at least three characters long, or the account would have no
 * address at all: « 🙂🙂 » and « 日本 » are refused here rather than silently
 * given an invented handle. Named through `params` for the reason `spritePixels`
 * gives in `#sprite` — a bare `custom` issue reads as « invalid value », and
 * this one deserves a sentence.
 *
 * What it does *not* check is whether the name is taken. That is a question for
 * the database, and it is asked in `@repo/auth` at sign-up and in `@repo/api` on
 * every rename.
 */
export const NAME_MAX_LENGTH = HANDLE_MAX_LENGTH;

export const profileNameInput = z
  .string()
  .trim()
  .min(1)
  .max(NAME_MAX_LENGTH)
  .refine((name) => handleFromName(name) !== null, {
    params: { rule: 'nameAddressable' },
  });

/**
 * Long enough for a few sentences, short enough that the profile header stays a
 * header. Newlines are kept — this is prose, and the page renders it as written.
 */
export const BIO_MAX_LENGTH = 280;

export const bioInput = z.string().trim().max(BIO_MAX_LENGTH);

/**
 * How many links a profile may carry, and how long one may be.
 *
 * Four because the header shows them in a row and a fifth would wrap it into a
 * list, which is a different component and a different page. No label to go with
 * a link: the host is the label, computed at render time, so a renamed site
 * relabels itself and nobody can write `Mon site` over an address that is not.
 */
export const PROFILE_LINKS_MAX = 4;
export const LINK_MAX_LENGTH = 200;

/**
 * `http`/`https` only, and stated rather than left to `z.url()`, which accepts
 * any scheme with a host — `javascript:` among them on some parsers. The page
 * puts these straight into an `href`.
 */
export const linkInput = z
  .url({ protocol: /^https?$/, hostname: z.regexes.domain })
  .max(LINK_MAX_LENGTH);

export const linksInput = z.array(linkInput).max(PROFILE_LINKS_MAX);

/**
 * The seed an avatar is drawn from when its owner has not picked a sprite.
 *
 * Drawn once, at sign-up, and never again: there is no « another one please »
 * anywhere on the site. It is the face an account starts with, not a slot
 * machine — and one that never moves is one readers can learn.
 *
 * A stored integer rather than a hash of the name, which is the same decision
 * seen from the other side: the drawing is how readers recognise someone, and
 * deriving it from the name would redraw it the day they rename themselves. The
 * bound is `int32 - 1` — large enough that two accounts signing up in the same
 * second are not sharing a face, small enough to be an integer in every JSON
 * parser that will ever read it.
 */
export const AVATAR_SEED_MAX = 2_147_483_646;

export function randomAvatarSeed(): number {
  return 1 + Math.floor(Math.random() * AVATAR_SEED_MAX);
}

/**
 * Wearing one of one's own drawings.
 *
 * Sent from the sprite's own page rather than from a picker on the profile: the
 * drawing is right there at full size, which is the moment somebody decides it
 * is the one they want to be known by. It also means the profile form has no
 * avatar field at all — this is the only door.
 *
 * A published drawing, and only one: an avatar travels on every byline, and the
 * address behind it has to open for whoever follows it. The server is where
 * that is enforced — see `setProfileAvatar`.
 *
 * One gesture, and no « take it off »: a face is changed by choosing another
 * one, the way it was chosen in the first place. The drawing the seed makes is
 * where an account starts rather than somewhere it goes back to — the one way
 * back to it is deleting the drawing being worn, and the column follows (see
 * `user_profile` in `@repo/db`). Which is also why the field is not nullable:
 * there is no request that means « none ».
 */
export const setAvatarInput = z.object({ spriteId: z.uuid() });

/**
 * The two lists a profile is read as. Sprites first, which is what a profile is
 * for; likes second, which is what its owner has been looking at.
 *
 * A search param rather than two routes: they share the header above them, and
 * switching tabs should not re-fetch a profile the browser already holds.
 */
export const PROFILE_TABS = ['sprites', 'likes'] as const;
export const DEFAULT_PROFILE_TAB = 'sprites';

export type ProfileTab = (typeof PROFILE_TABS)[number];

export const profileTabInput = z
  .enum(PROFILE_TABS)
  .default(DEFAULT_PROFILE_TAB);

export const profileHandleInput = z.object({ handle: handleInput });

/**
 * Every field of the form at once, and every field required.
 *
 * A whole-profile write rather than one procedure per field: the dialog submits
 * once, and a partial update would leave the server unable to tell « the reader
 * cleared their bio » from « the reader did not touch it ». Clearing is what the
 * empty string and the empty array mean here.
 *
 * Two fields it deliberately does *not* carry.
 *
 * No handle: it is derived from the name by the server, on this same write. A
 * client sending one would be claiming an address rather than a name, and the
 * two must not be able to disagree.
 *
 * No avatar either. That is `setAvatarInput` above, sent from the page of the
 * drawing being worn — so this form is about what somebody says, and the avatar
 * is chosen where it can actually be seen.
 */
export const updateProfileInput = z.object({
  name: profileNameInput,
  bio: bioInput,
  links: linksInput,
});

export type UpdateProfileInput = z.infer<typeof updateProfileInput>;
