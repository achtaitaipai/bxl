import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';

// Duplicated from packages/seed/src/data/users.ts, which exposes no export map
// to import them from. Keep the two in step.
const DEMO_EMAIL = 'demo@example.com';
const DEMO_PASSWORD = 'demo1234';

/**
 * The one thing no server test can prove: that a like reaches its author's
 * screen without the page being asked for again.
 *
 * Two contexts rather than two pages, because the whole point is two sessions —
 * pages in one context share a cookie jar, and both would be the same reader.
 *
 * The actor is a guest rather than a second demo account, and deliberately: the
 * seed gives every demo account likes it already holds, and a like the author
 * has already been told about is announced once and no more. A guest is a reader
 * who has done nothing yet, so the notification below is certain to be new.
 */
test('an author is told about a like without reloading', async ({
  browser,
}) => {
  const authorContext = await browser.newContext();
  const readerContext = await browser.newContext();
  const author = await authorContext.newPage();
  const reader = await readerContext.newPage();

  await author.goto('/sign-in');
  await author.getByLabel(t('auth.field.email')).fill(DEMO_EMAIL);
  await author.getByLabel(t('auth.field.password')).fill(DEMO_PASSWORD);
  await author.getByRole('button', { name: t('auth.signIn.submit') }).click();
  await expect(author.getByText(DEMO_EMAIL)).toBeVisible();

  // Where the author's own drawings are, by the handle the seed minted — which
  // is random, so it is read off the page rather than written down here.
  await author.getByRole('button', { name: DEMO_EMAIL }).click();
  await author.getByRole('menuitem', { name: t('header.myProfile') }).click();
  await expect(author).toHaveURL(/\/u\//);
  const profileUrl = author.url();

  const bell = author.getByRole('banner').getByRole('button', {
    name: new RegExp(`^(${t('notification.bell')}|\\d+ unread)`),
  });

  // The seed leaves lines waiting, so the badge starts somewhere. Opening the
  // panel settles it — and it is from a settled bell that the arrival below is
  // legible as an arrival.
  await bell.click();
  await expect(author.getByText(t('notification.seeAll'))).toBeVisible();
  await author.keyboard.press('Escape');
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

  await author
    .getByRole('banner')
    .getByRole('link', { name: t('header.newSprite') })
    .click();
  await author.getByLabel(t('sprite.form.title')).fill(title);
  await author
    .getByLabel(t('sprite.form.category'))
    .selectOption({ label: t('sprite.category.people') });
  await author.getByRole('radio', { name: t('sprite.color.blue') }).click();
  const canvas = author.getByRole('grid', { name: t('sprite.form.canvas') });
  const row = canvas.getByRole('row').nth(6);
  await row.getByRole('gridcell').nth(1).click();
  await row.getByRole('gridcell').nth(5).click();
  await author.getByRole('button', { name: t('newSprite.submit') }).click();
  await author
    .getByRole('button', { name: t('sprite.publish.confirmSubmit') })
    .click();
  await expect(author).toHaveURL(/\/u\//);

  // The upgrade — and from here on the tab is left alone.
  await guestMenu.click();
  await author.getByRole('menuitem', { name: t('header.signUp') }).click();
  await author.getByLabel(t('auth.field.name')).fill('Ada Upgraded');
  await author.getByLabel(t('auth.field.email')).fill(email);
  await author.getByLabel(t('auth.field.password')).fill('e2e-password');
  await author.getByRole('button', { name: t('auth.signUp.submit') }).click();
  await expect(author).toHaveURL(/\/u\//);
  await expect(
    author.getByRole('navigation').getByRole('button', { name: email }),
  ).toBeVisible();

  const bell = author.getByRole('banner').getByRole('button', {
    name: new RegExp(`^(${t('notification.bell')}|\\d+ unread)`),
  });
  // A brand new account, so the bell starts quiet on its own — there is nothing
  // to settle first, unlike above.
  await expect(bell).toHaveAccessibleName(t('notification.bell'));
  const profileUrl = author.url();

  // A demo account this time, since the guest slot is taken by the author.
  await reader.goto('/sign-in');
  await reader.getByLabel(t('auth.field.email')).fill(DEMO_EMAIL);
  await reader.getByLabel(t('auth.field.password')).fill(DEMO_PASSWORD);
  await reader.getByRole('button', { name: t('auth.signIn.submit') }).click();
  await expect(reader.getByText(DEMO_EMAIL)).toBeVisible();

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
