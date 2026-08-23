import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';
import { signInAsModerator } from '#moderator';

/**
 * Somebody flags a drawing, and a moderator hears about it and reads what they
 * said.
 *
 * The reporter is a **visitor with no session at all**, which is the point of
 * the whole shape: reporting opens a guest session on the gesture, the way a
 * like does, rather than sending the reader to sign in and hoping they come
 * back. If that ever regresses this spec fails at the first press.
 *
 * One test rather than two, and deliberately. `signInAsModerator` is the most
 * expensive thing in this suite — two sign-ins through the real provider and a
 * `pnpm` spawn between them — and the run shares one fixed window of the
 * limiter in `apps/server/src/trpc-limits.ts` with every other spec. Split in
 * two, this file spent enough of that window to fail the specs after it.
 */
// An account opened through the real provider and a `pnpm moderator` spawn in
// the middle: this one does not fit the suite's thirty seconds.
test.setTimeout(90_000);

/** The seeded drawing the whole spec is about. */
const SLUG = 'rocket';

/**
 * The report count is a control whose accessible name is the number, not the
 * tooltip — the same shape the like and fork counts wear, so it is found the
 * same way: by the *form* of the name rather than by a value the run decides.
 */
const countName = new RegExp(
  `^(${t('report.count', { count: '\\d+' })}|${t('report.countOne', { count: '\\d+' })})$`,
);

test('a visitor with no account reports a sprite, and a moderator is told and reads it', async ({
  page,
  browser,
}) => {
  const stamp = Date.now();
  const message = `Reported by the e2e suite at ${stamp}, which is a sentence.`;

  // The moderator has to exist *before* the report, or there is nobody for the
  // fan-out to write a line to.
  const moderator = await signInAsModerator(browser, {
    sub: `e2e-report-mod-${stamp}`,
    email: `e2e-report-mod-${stamp}@example.test`,
    name: `Report moderator ${stamp}`,
  });

  // ---- a visitor reports, without ever signing in ------------------------
  await page.goto(`/s/${SLUG}`);
  // Nothing in the header offers a way out of being signed out, and the spec
  // never takes one: this is the claim.
  await expect(
    page.getByRole('link', { name: t('header.signIn') }),
  ).toBeVisible();

  await page.getByRole('button', { name: t('common.more') }).click();
  await page.getByRole('menuitem', { name: t('report.action') }).click();

  const dialog = page.getByRole('dialog', { name: t('report.sprite') });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel(t('report.field')).fill(message);
  await dialog.getByRole('button', { name: t('report.submit') }).click();

  // The whole body is replaced by the thanks — there is nothing left to do.
  await expect(dialog.getByText(t('report.sent'))).toBeVisible();
  await dialog
    .getByRole('button', { name: t('common.close') })
    .last()
    .click();

  // ---- the same visitor is refused a second time -------------------------
  await page.getByRole('button', { name: t('common.more') }).click();
  await page.getByRole('menuitem', { name: t('report.action') }).click();
  const again = page.getByRole('dialog', { name: t('report.sprite') });
  await again
    .getByLabel(t('report.field'))
    .fill(`Saying it twice, at ${stamp}.`);
  await again.getByRole('button', { name: t('report.submit') }).click();
  // The server's own sentence, reached through `AUTHORED_CODES` — a CONFLICT is
  // one of the codes `apiErrorMessage` lets through verbatim.
  await expect(
    again.getByText(t('error.report.duplicate'), { exact: false }),
  ).toBeVisible();
  await again.getByRole('button', { name: t('common.cancel') }).click();

  // ---- and is shown no count, being nobody in particular ------------------
  await expect(page.getByRole('button', { name: countName })).toHaveCount(0);

  // ---- it reached the moderator's bell -----------------------------------
  await moderator.goto('/');
  // The bell renames itself to its badge once something is unread — see
  // `NotificationBell` — so it is matched by either name, the same way
  // `notification.spec.ts` matches it.
  const bell = moderator.getByRole('banner').getByRole('button', {
    name: new RegExp(`^(${t('notification.bell')}|\\d+ unread)`),
  });
  // The report is what put a number on it: a brand-new moderator account has
  // nothing else to be told about.
  await expect(bell).toHaveAccessibleName(
    t('notification.badgeOne', { count: 1 }),
  );
  await bell.click();

  // « X reported Rocket », leading to the drawing rather than to a console.
  await expect(
    moderator
      .getByRole('link', {
        name: new RegExp(
          t('notification.report', { actor: '', target: 'Rocket' }).trim(),
        ),
      })
      .first(),
  ).toBeVisible();

  // ---- and the count is on the ordinary page, with the words behind it ----
  await moderator.goto(`/s/${SLUG}`);

  // Beside the likes and the forks rather than in a console of its own —
  // `moderation/router.ts` says why there is no console.
  const count = moderator.getByRole('button', { name: countName });
  await expect(count).toBeVisible();
  await count.click();

  // The number is only a signal; the sentence is what a moderator acts on.
  await expect(moderator.getByText(message)).toBeVisible();

  await moderator.context().close();
});
