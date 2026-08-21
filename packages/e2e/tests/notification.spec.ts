import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { t } from '@repo/i18n';
import { openAccount } from '#sign-in';

/**
 * A drawing of one's own, published.
 *
 * Both tests here need an author with something to be liked, and neither can
 * borrow one from the seed any more: its accounts have no credential behind
 * them — Google is the only door — so they are bylines to read, never sessions
 * to hold.
 *
 * The row and the colour are arguments because `sprite_pixels_unique` makes a
 * published drawing a claim, and these sprites outlive the run: two identical
 * ones inside one suite is the second one refused.
 */
async function publish(
  page: Page,
  { title, color, row }: { title: string; color: string; row: number },
): Promise<void> {
  await page
    .getByRole('banner')
    .getByRole('link', { name: t('header.newSprite') })
    .click();
  await page.getByLabel(t('sprite.form.title')).fill(title);
  // The category is asked rather than defaulted — the studio opens on an empty
  // select — so it is answered here or nothing publishes.
  await page
    .getByLabel(t('sprite.form.category'))
    .selectOption({ label: t('sprite.category.people') });

  await page.getByRole('radio', { name: color }).click();
  const canvas = page.getByRole('grid', { name: t('sprite.form.canvas') });
  const painted = canvas.getByRole('row').nth(row);
  await painted.getByRole('gridcell').nth(1).click();
  await painted.getByRole('gridcell').nth(5).click();

  await page.getByRole('button', { name: t('newSprite.submit') }).click();
  await page
    .getByRole('button', { name: t('sprite.publish.confirmSubmit') })
    .click();
  // A published sprite lands on its author's own profile.
  await expect(page).toHaveURL(/\/u\//);
}

/**
 * The one thing no server test can prove: that a like reaches its author's
 * screen without the page being asked for again.
 *
 * Two contexts rather than two pages, because the whole point is two sessions —
 * pages in one context share a cookie jar, and both would be the same reader.
 *
 * The actor is a guest rather than a second account, and deliberately: a guest
 * is a reader who has done nothing yet, so the notification below is certain to
 * be new rather than one the author was told about earlier in the run.
 */
test('an author is told about a like without reloading', async ({
  browser,
}) => {
  const authorContext = await browser.newContext();
  const readerContext = await browser.newContext();
  const author = await authorContext.newPage();
  const reader = await readerContext.newPage();

  const stamp = Date.now();

  await author.goto('/sign-in');
  await openAccount(
    author,
    { sub: `e2e-told-${stamp}`, email: `e2e-told-${stamp}@example.test` },
    'Ada Told',
  );
  await publish(author, {
    title: `Told sprite ${stamp}`,
    color: t('sprite.color.green'),
    row: 2,
  });
  // Publishing left the author on their own page, which is the address the
  // reader is about to be sent to.
  const profileUrl = author.url();

  const bell = author.getByRole('banner').getByRole('button', {
    name: new RegExp(`^(${t('notification.bell')}|\\d+ unread)`),
  });

  // A brand new account, so the bell starts quiet on its own: it is from a
  // settled bell that the arrival below is legible as an arrival.
  await expect(bell).toHaveAccessibleName(t('notification.bell'));

  // Meanwhile, in the other browser: a reader with no history at all.
  await reader.goto('/sign-in');
  await reader.getByRole('button', { name: t('auth.signIn.guest') }).click();
  await expect(reader).toHaveURL('/');

  await reader.goto(profileUrl);
  await reader.getByRole('article').first().getByRole('link').click();

  const like = reader.locator('article button[aria-pressed]');
  await expect(like).toBeVisible();
  // The guest has liked nothing, so this is the one direction the button can go.
  await expect(like).toHaveAttribute('aria-pressed', 'false');
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', 'true');

  // And this is the assertion the feature exists for: the author's page has not
  // been navigated, reloaded or clicked since the bell was settled.
  await expect(bell).toHaveAccessibleName(
    t('notification.badgeOne', { count: 1 }),
  );

  // The line itself, and the state that is not the badge: opening the panel
  // said the arrival had been seen, never that it had been read. Read off the
  // `sr-only` word rather than off the dot beside it — that is where the state
  // is actually said, and a dot is nothing a reader can be asked about.
  await bell.click();
  await expect(
    author.getByText(t('notification.unread'), { exact: true }).first(),
  ).toBeAttached();

  await authorContext.close();
  await readerContext.close();
});

/**
 * The same claim, across the one moment the stream cannot see on its own.
 *
 * A guest becoming an account never passes through « signed out »: the session
 * goes straight from one reader to the other, and the subscription's key holds
 * nothing of who is asking. Left to itself the connection stays open, addressed
 * server-side to a user id `transferGuestContent` has just deleted — and the bus
 * is silent about a key nobody emits to, so the reader is simply never told
 * anything again. Nothing but a reload would fix it, and nothing but this test
 * would notice.
 *
 * The guest publishes here so that there is a drawing of theirs to like. A row
 * and a colour no other spec paints, for the reason `guest-upgrade.spec.ts`
 * gives: `sprite_pixels_unique` makes a published drawing a claim, and these
 * sprites outlive the run.
 */
test('an upgraded guest is still told, on the same tab', async ({
  browser,
}) => {
  const stamp = Date.now();
  const email = `e2e-upgraded-${stamp}@example.test`;
  const title = `Upgraded sprite ${stamp}`;

  const authorContext = await browser.newContext();
  const readerContext = await browser.newContext();
  const author = await authorContext.newPage();
  const reader = await readerContext.newPage();

  await author.goto('/sign-in');
  await author.getByRole('button', { name: t('auth.signIn.guest') }).click();
  await expect(author).toHaveURL('/');

  const guestMenu = author
    .getByRole('navigation')
    .getByRole('button', { name: t('auth.guest.name') });
  await expect(guestMenu).toBeVisible();

  await publish(author, {
    title,
    color: t('sprite.color.blue'),
    row: 6,
  });

  // The upgrade — and from here on the tab is left alone.
  await guestMenu.click();
  await author.getByRole('menuitem', { name: t('header.signUp') }).click();
  await openAccount(
    author,
    { sub: `e2e-upgraded-${stamp}`, email },
    'Ada Upgraded',
  );
  await expect(author).toHaveURL(/\/u\//);
  await expect(
    author
      .getByRole('navigation')
      .getByRole('button', { name: 'Ada Upgraded' }),
  ).toBeVisible();

  const bell = author.getByRole('banner').getByRole('button', {
    name: new RegExp(`^(${t('notification.bell')}|\\d+ unread)`),
  });
  // A brand new account, so the bell starts quiet on its own — there is nothing
  // to settle first, unlike above.
  await expect(bell).toHaveAccessibleName(t('notification.bell'));
  const profileUrl = author.url();

  // A second account this time, since the guest slot is taken by the author.
  const readerEmail = `e2e-upreader-${stamp}@example.test`;
  await reader.goto('/sign-in');
  await openAccount(
    reader,
    { sub: `e2e-upreader-${stamp}`, email: readerEmail },
    'Ada Reader',
  );
  await expect(
    reader.getByRole('navigation').getByRole('button', { name: 'Ada Reader' }),
  ).toBeVisible();

  await reader.goto(profileUrl);
  await reader.getByRole('article').first().getByRole('link').click();

  const like = reader.locator('article button[aria-pressed]');
  await expect(like).toHaveAttribute('aria-pressed', 'false');
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', 'true');

  await expect(bell).toHaveAccessibleName(
    t('notification.badgeOne', { count: 1 }),
  );

  await authorContext.close();
  await readerContext.close();
});
