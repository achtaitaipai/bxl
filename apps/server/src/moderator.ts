import { parseArgs } from 'node:util';
import { closeDb, db } from '@repo/db';
import { user } from '@repo/db/schema';
import {
  USER_ROLE_MEMBER,
  USER_ROLE_MODERATOR,
} from '@repo/contract/moderation';
import { logger } from '@repo/logger';
import { eq } from 'drizzle-orm';

/**
 * Grants the moderator role, or takes it back.
 *
 *   pnpm moderator someone@example.com
 *   pnpm moderator someone@example.com --revoke
 *
 * **The only door.** There is no procedure that writes this column and there is
 * deliberately not going to be one: a privilege handed out over HTTP is a
 * privilege with an attack surface, and the first moderator would have had to
 * come from somewhere anyway. So it comes from here — somebody at a terminal,
 * with the database already in front of them.
 *
 * A second entry beside `migrate.ts` for the reason that one gives about the
 * release step: same image, same bundle, so `node dist/moderator.mjs <email>`
 * works in production where a checkout and `tsx` do not exist.
 *
 * It writes the role and nothing else. Banning is a moderator's own job, from
 * the pages the ban is about, where there is something to look at before
 * deciding — see `@repo/api`'s `features/moderation`.
 *
 * Straight through drizzle rather than through `@repo/auth`, the way `@repo/seed`
 * writes its rows: a role is a column, and booting a Better Auth instance to
 * set one would be borrowing a session resolver to do an UPDATE.
 */
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { revoke: { type: 'boolean', default: false } },
});

const [email] = positionals;
const role = values.revoke ? USER_ROLE_MEMBER : USER_ROLE_MODERATOR;

try {
  if (!email) {
    throw new Error('Usage: pnpm moderator <email> [--revoke]');
  }

  const [row] = await db
    .update(user)
    .set({ role })
    // By address, because an email is what a person has to hand — an id is
    // something they would have to go and look up in the very database this
    // command exists so they do not have to open.
    .where(eq(user.email, email))
    .returning({ name: user.name, isAnonymous: user.isAnonymous });

  if (!row) {
    throw new Error(`No account is registered to ${email}.`);
  }

  // After the write rather than before it, and left as a warning rather than a
  // refusal: the row is a guest's, the update has already happened, and undoing
  // it would be a second write to make a point. A guest cannot be a moderator
  // in any way that lasts — the session expires in seven days and the row goes
  // with it — so what is worth doing here is saying so.
  if (row.isAnonymous) {
    logger.warn(
      { email },
      'that account is a guest — the role goes when their session does',
    );
  }

  logger.info({ email, name: row.name, role }, 'role set');
} catch (error) {
  logger.fatal({ err: error }, 'could not set the role');
  process.exitCode = 1;
} finally {
  // The app's own connection is opened by importing @repo/db, and holds the
  // event loop open even when nothing here used it.
  await closeDb();
}
