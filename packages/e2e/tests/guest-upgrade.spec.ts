import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';

test('a guest keeps their sprites when they open an account', async ({
  page,
}) => {
  // Unique per run: the account outlives the test — same convention as
  // publish.spec.ts.
  const stamp = Date.now();
  const email = `e2e-guest-${stamp}@example.test`;
  const title = `Guest sprite ${stamp}`;

  await page.goto('/sign-in');
  await page.getByRole('button', { name: t('auth.signIn.guest') }).click();
  await expect(page).toHaveURL('/');

  // Named after the guest and not after the `temp@<uuid>.com` Better Auth
  // minted for them — an address they never chose has no business in the header.
  // The name comes from the same key `generateName` words it with.
  const account = page
    .getByRole('navigation')
    .getByRole('button', { name: t('auth.guest.name') });
  await expect(account).toBeVisible();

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

  // The same two clicks publish.spec.ts explains, addressed by coordinates for
  // the same reason: a cell's accessible name changes under the click.
  //
  // A row below the one that spec paints, because `sprite_pixels_unique` makes
  // a drawing a claim: the sprite published here outlives the test, and an
  // identical one submitted later in the run would be refused.
  await page.getByRole('radio', { name: t('sprite.color.red') }).click();
  const canvas = page.getByRole('grid', { name: t('sprite.form.canvas') });
  const row = canvas.getByRole('row').nth(4);
  await row.getByRole('gridcell').nth(2).click();
  await row.getByRole('gridcell').nth(3).click();

  // The create screen asks before it publishes — publish.spec.ts is where that
  // confirmation is checked; here it is only on the way to the sign-up.
  await page.getByRole('button', { name: t('newSprite.submit') }).click();
  await page
    .getByRole('button', { name: t('sprite.publish.confirmSubmit') })
    .click();
  // A published sprite lands on its author's own profile, which is a public
  // address built from their handle — a guest's is derived from « Guest ».
  await expect(page).toHaveURL(/\/u\//);
  await expect(page.getByRole('heading', { name: title })).toBeVisible();

  // The way out of a guest session that keeps what it drew, and the only entrance
  // to it: /sign-up is reachable from the menu alone once there is a session.
  await account.click();
  await page.getByRole('menuitem', { name: t('header.signUp') }).click();
  await expect(page).toHaveURL(/\/sign-up$/);

  await page.getByLabel(t('auth.field.name')).fill('Ada Guest');
  await page.getByLabel(t('auth.field.email')).fill(email);
  await page.getByLabel(t('auth.field.password')).fill('e2e-password');
  await page.getByRole('button', { name: t('auth.signUp.submit') }).click();

  // Signed up, the anonymous user retired — and the sprite still on the page
  // that lists what this session owns. Nothing but `onLinkAccount` puts it here:
  // its author id was the one Better Auth just deleted.
  //
  // A different address from the one above: the new account has a profile and a
  // handle of its own, and the guest's was cascaded away with the guest.
  await expect(page).toHaveURL(/\/u\//);
  await expect(
    page.getByRole('navigation').getByRole('button', { name: email }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
});
