import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';
import { signInAsModerator } from '#moderator';
import { openAccount } from '#sign-in';

/**
 * A moderator takes a drawing out of the world, and puts it back.
 *
 * Two accounts and two browser contexts, because that is the claim: what one of
 * them can still see is exactly what the other cannot. The author's own sprite
 * is used rather than a seeded one so the run leaves the demo feed as it found
 * it — and so the « its own author cannot see it either » half has somebody to
 * be about.
 */
// Two accounts opened through the real provider, a drawing made cell by cell,
// and a `pnpm` spawn in the middle of it: this one does not fit the suite's
// thirty seconds, and none of the three is the part worth trimming.
test.setTimeout(90_000);

test('a moderator can ban a sprite, and only they still see it', async ({
  page,
  browser,
}) => {
  const stamp = Date.now();
  const title = `Ban ${stamp}`;

  // ---- the author draws something ----------------------------------------
  await page.goto('/sign-in');
  await openAccount(
    page,
    { sub: `e2e-author-${stamp}`, email: `e2e-author-${stamp}@example.test` },
    `Author ${stamp}`,
  );

  await page
    .getByRole('banner')
    .getByRole('link', { name: t('header.newSprite') })
    .click();
  await page.getByLabel(t('sprite.form.title')).fill(title);
  await page
    .getByLabel(t('sprite.form.category'))
    .selectOption({ label: t('sprite.category.objects') });

  // A drawing of its own: `sprite_pixels_unique` refuses a second copy of any
  // other, so the pixels are what make this spec repeatable. The stamp is not
  // available to the canvas, so the shape is drawn from the clock instead —
  // eight cells picked by the low digits of the moment.
  const canvas = page.getByRole('grid', { name: t('sprite.form.canvas') });
  await page.getByRole('radio', { name: t('sprite.color.red') }).click();
  for (const [row, column] of cellsFor(stamp)) {
    await canvas
      .getByRole('row')
      .nth(row)
      .getByRole('gridcell')
      .nth(column)
      .click();
  }

  // Published outright rather than set aside: this spec is about a drawing out
  // in the world being taken back out of it.
  await page.getByRole('button', { name: t('newSprite.submit') }).click();
  await page
    .getByRole('button', { name: t('sprite.publish.confirmSubmit') })
    .click();

  // Publishing lands on the author's own gallery rather than on the drawing —
  // the same place setting one aside lands — so the sprite's address is reached
  // by following its cell, which is how a reader reaches it too.
  await expect(page).toHaveURL(/\/u\//);
  await page
    .getByRole('article')
    .filter({ hasText: title })
    .getByRole('link', { name: title })
    .click();
  await expect(page).toHaveURL(/\/s\//);
  const address = new URL(page.url()).pathname;

  // ---- a moderator bans it ------------------------------------------------
  const modPage = await signInAsModerator(browser, {
    sub: `e2e-mod-${stamp}`,
    email: `e2e-mod-${stamp}@example.test`,
    name: `Mod ${stamp}`,
  });

  await modPage.goto(address);

  // Behind « ⋯ » with everything else the fiche can do — see `SpriteMenu` — and
  // the act is confirmed in a dialog, an item of a menu having nowhere to arm.
  await modPage.getByRole('button', { name: t('common.more') }).click();
  const ban = modPage.getByRole('menuitem', {
    name: t('moderation.banSprite'),
  });
  await expect(ban).toBeVisible();
  await ban.click();
  await modPage
    .getByRole('alertdialog', { name: t('moderation.banSprite') })
    .getByRole('button', { name: t('moderation.banSpriteConfirm') })
    .click();

  // The badge is what says the page in front of them is one nobody else has.
  await expect(modPage.getByText(t('sprite.status.banned'))).toBeVisible();

  // ---- nobody else can reach it -------------------------------------------
  // The author, who is still signed in and still on the page, reloads onto the
  // app's own not-found screen. The one case a misplaced `or` breaks.
  await page.reload();
  await expect(
    page.getByRole('heading', { level: 1, name: t('notFound.title') }),
  ).toBeVisible();

  const visitor = await browser.newContext();
  const visitorPage = await visitor.newPage();
  await visitorPage.goto(address);
  await expect(
    visitorPage.getByRole('heading', { level: 1, name: t('notFound.title') }),
  ).toBeVisible();

  await visitorPage.goto('/');
  await expect(visitorPage.getByRole('heading', { name: title })).toHaveCount(
    0,
  );

  // ---- and unbanning gives it back ----------------------------------------
  await modPage.getByRole('button', { name: t('common.more') }).click();
  await modPage
    .getByRole('menuitem', { name: t('moderation.unbanSprite') })
    .click();
  await modPage
    .getByRole('alertdialog', { name: t('moderation.unbanSprite') })
    .getByRole('button', { name: t('moderation.unbanSpriteConfirm') })
    .click();
  await expect(modPage.getByText(t('sprite.status.banned'))).toHaveCount(0);

  await visitorPage.goto(address);
  await expect(visitorPage.getByRole('heading', { name: title })).toBeVisible();

  await modPage.context().close();
  await visitor.close();
});

/**
 * Eight cells nobody else in this suite will draw, read off the clock.
 *
 * `sprite_pixels_unique` is global and permanent, and a banned sprite keeps its
 * claim on the drawing — deliberately, it being what stops somebody redrawing
 * their way round a ban. So a spec that runs twice needs two drawings, and the
 * only value it has that is different each time is the moment it started.
 */
function cellsFor(stamp: number): [number, number][] {
  return Array.from({ length: 8 }, (_, row) => [
    row,
    Math.floor(stamp / 8 ** row) % 8,
  ]);
}
