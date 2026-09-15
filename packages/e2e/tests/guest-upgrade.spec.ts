import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';
import { openAccount } from '#sign-in';
import { saves } from '#studio';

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
  // The name comes from the same key the sign-up hook words it with. The
  // adjective in it is drawn, so the spec matches any word there — and still
  // through the key, so a change of wording breaks it at the same commit.
  const account = page.getByRole('navigation').getByRole('button', {
    name: new RegExp(`^${t('auth.guest.name', { adjective: '\\w+' })}$`),
  });
  await expect(account).toBeVisible();

  await page
    .getByRole('banner')
    .getByRole('link', { name: t('header.newSprite') })
    .click();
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

  // The two fields are asked for by the press rather than typed before it —
  // publish.spec.ts is where that dialog is checked; here it is only on the way
  // to the account. The category is asked rather than defaulted, so it is
  // answered there or nothing publishes.
  await saves(page, {
    press: t('newSprite.submit'),
    title,
    category: t('sprite.category.people'),
    publishes: true,
  });
  // A published sprite lands on its author's own profile, which is a public
  // address built from their handle — a guest's is derived from « Sleepy
  // Guest », or whichever adjective they drew.
  await expect(page).toHaveURL(/\/u\//);
  await expect(page.getByRole('heading', { name: title })).toBeVisible();

  // The way out of a guest session that keeps what it drew, and the only
  // entrance to it: the item is in the menu alone, and it leads to /sign-in
  // like everyone else's — the page hides the guest button from a guest, so
  // what is left on it is the one button this item exists for.
  //
  // This is the spec that matters most to the Google migration. The anonymous
  // plugin links the two accounts from a hook on `/callback/*`, reading the
  // guest session out of the request's own cookie — so it is also the assertion
  // that the cookie survived a round trip through another origin. It would not
  // under `SameSite=Strict`, and nothing else here would notice.
  await account.click();
  await page.getByRole('menuitem', { name: t('header.signUp') }).click();
  await expect(page).toHaveURL(/\/sign-in$/);

  // The page reads the session and speaks to a guest rather than to a stranger:
  // its own heading, the sentence answering « do I lose what I drew », and no
  // guest button — the one item the menu above exists for is what is left.
  await expect(
    page.getByRole('heading', { name: t('auth.signIn.upgradeTitle') }),
  ).toBeVisible();
  await expect(
    page.getByText(t('auth.signIn.upgradeDescription')),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: t('auth.signIn.guest') }),
  ).toBeHidden();

  await openAccount(page, { sub: `e2e-guest-${stamp}`, email }, 'Ada Guest');

  // The account opened, the anonymous user retired — and the sprite still on
  // the page that lists what this session owns. Nothing but `onLinkAccount`
  // puts it here: its author id was the one Better Auth just deleted.
  //
  // A different address from the one above: the new account has a profile and a
  // handle of its own, and the guest's was cascaded away with the guest.
  await expect(page).toHaveURL(/\/u\//);
  await expect(
    page.getByRole('navigation').getByRole('button', { name: 'Ada Guest' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
});
