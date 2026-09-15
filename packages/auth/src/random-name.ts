/**
 * The name an account is born under.
 *
 * Nobody types a name any more: Google is the only door, and the name it would
 * offer is a civil one. Writing that to `user.name` would make this a site of
 * real names by default, which is not what it has ever been — everyone here has
 * always chosen what they are called. So an account is born under a pseudonym,
 * and `/welcome` is where it can be traded for a chosen one. Somebody who never
 * gets round to it is not carrying a placeholder: « Cobalt Newt » is a name.
 *
 * Which is why the scopes in `#auth` stop at `openid email`: a name this file
 * always overwrites is one there was never any reason to ask a reader for.
 *
 * Here rather than in `@repo/contract` even though the profile rules live
 * there, because a name is only ever minted by the hook in `#auth` and the
 * browser has no use for one: shipping four thousand words to it would be
 * paying bundle for a decision it does not take.
 *
 * Two words with a space, where `randomSpriteTitle` in `apps/web` writes
 * `fluffy-aardvark` with a hyphen. Both fold to the same shape of address, and
 * the difference is for readers: a byline says « Ember Wren » made
 * « fluffy-aardvark », and neither half has to be guessed at.
 *
 * **Short and hand-picked, where `random-title.ts` vendors a curated list of
 * thousands.** That file explains the usual reasoning — a vocabulary nobody can
 * review by hand needs one that somebody else already has — and it does not
 * apply to sixty-four nouns, which is a list one person can read to the end.
 * Which is the work this one has had: no animal whose name doubles as an insult
 * in English, because the pairing is somebody's name for as long as they keep
 * it. It also has to run where `random-title.ts` does not — inside the server,
 * bundled by tsdown, with no Vite `?raw` to read a `.txt` with.
 *
 * Every word is nine letters at most and already `[a-z]`, which is what leaves
 * `resolveName` room to hang a number off a pair that collides:
 * `NAME_MAX_LENGTH` less the four digits and their space. Two words are also
 * what keeps a drawn name clear of `RESERVED_HANDLES`, every one of which is a
 * single word and so cannot be spelled with a hyphen in it. The test in
 * `@repo/api` walks the whole product and pins both.
 *
 * The adjectives do a second job: one of them in front of `auth.guest.name` is
 * what a guest is called — « Sleepy Guest » — and what tells two guests apart
 * without a number. See `resolveGuestName` in `#profile`; the same test walks
 * those sixty-four too.
 */
export const NAME_ADJECTIVES = [
  'amber',
  'azure',
  'brass',
  'brave',
  'brisk',
  'bronze',
  'calm',
  'chirpy',
  'clever',
  'cobalt',
  'copper',
  'coral',
  'cosy',
  'crimson',
  'cyan',
  'daring',
  'dusty',
  'eager',
  'ember',
  'fabled',
  'garnet',
  'gentle',
  'giddy',
  'ginger',
  'glossy',
  'golden',
  'hazel',
  'humble',
  'indigo',
  'ivory',
  'jade',
  'jolly',
  'keen',
  'lilac',
  'lively',
  'lucky',
  'magenta',
  'maroon',
  'mauve',
  'mellow',
  'merry',
  'mint',
  'navy',
  'nimble',
  'ochre',
  'olive',
  'opal',
  'pearl',
  'plucky',
  'plum',
  'quartz',
  'quiet',
  'rapid',
  'roving',
  'ruby',
  'russet',
  'saffron',
  'sage',
  'sepia',
  'sienna',
  'silent',
  'silver',
  'slate',
  'sleepy',
] as const;

export const NAME_CREATURES = [
  'avocet',
  'badger',
  'beetle',
  'bison',
  'bittern',
  'camel',
  'chamois',
  'cicada',
  'crane',
  'cricket',
  'dipper',
  'dolphin',
  'dormouse',
  'egret',
  'falcon',
  'ferret',
  'finch',
  'gannet',
  'gecko',
  'gibbon',
  'goose',
  'hare',
  'hedgehog',
  'heron',
  'hornet',
  'ibex',
  'jackdaw',
  'kestrel',
  'lemur',
  'lizard',
  'lynx',
  'magpie',
  'marmot',
  'marten',
  'mole',
  'moose',
  'moth',
  'narwhal',
  'newt',
  'ocelot',
  'osprey',
  'otter',
  'owl',
  'panther',
  'pelican',
  'pika',
  'puffin',
  'quail',
  'rabbit',
  'raven',
  'robin',
  'salmon',
  'seal',
  'skink',
  'sparrow',
  'squid',
  'starling',
  'tapir',
  'tern',
  'turtle',
  'vole',
  'walrus',
  'wombat',
  'wren',
] as const;

/**
 * One name, drawn once — the same call `createProfile` makes for the avatar, at
 * the same moment, for the same reason: what readers recognise somebody by must
 * not move under them afterwards.
 *
 * Free is not guaranteed and is not checked here. Four thousand pairs against a
 * few hundred accounts makes a collision uncommon rather than impossible, and
 * `resolveName` is what settles it — by numbering.
 */
export function randomName(): string {
  return `${pick(NAME_ADJECTIVES)} ${pick(NAME_CREATURES)}`;
}

/**
 * One word, capitalised.
 *
 * Capitalised here rather than stored capitalised: the lists are the alphabet
 * the fold reads, and how a name is presented is one decision, made once — for
 * an account's two words here, and for a guest's one in `resolveGuestName`.
 */
export function capitalise(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * One word from a list, capitalised.
 *
 * The fallback is unreachable — both lists are sixty-four long — and it is here
 * rather than a `!` because that would be the same claim made where nothing can
 * check it. It reads as half a name rather than as a crash inside a sign-up.
 */
function pick(words: readonly string[]): string {
  return capitalise(words[Math.floor(Math.random() * words.length)] ?? '');
}
