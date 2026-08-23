import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';
import { openAccount } from '#sign-in';

/**
 * « This one is mine », on the one seeded drawing nobody signed.
 *
 * The address is the seed's `inherited` entry — see `src/data/sprites.ts` in
 * `@repo/seed`, which is where the row with a null `author_id` comes from. It is
 * named here rather than found by scrolling for a byline, because that is the
 * whole fixture: no other sprite in the gallery is in this state, and a spec
 * that hunted for one would be asserting on whichever tile happened to be first.
 *
 * **This spec consumes its fixture.** Claiming is one-way — there is no
 * procedure that gives a drawing back — so the sprite is authored from here
 * until the next `db:seed`, and nothing else may depend on it being unsigned.
 * Every other spec toggles what it touches; this one cannot, and says so.
 */
const INHERITED = '/s/wooden-crate';

// Its own account rather than one of the seed's, for the reason `like.spec.ts`
// gives: the demo accounts have no credential behind them, so they are bylines
// to read and never sessions to hold.
const CLAIMER = {
  sub: 'e2e-claim-reader',
  email: 'e2e-claim-reader@example.test',
};

test('a signed-in reader claims a drawing nobody signed', async ({ page }) => {
  // Signed out first, because the byline is the fixture: if this reads a name,
  // the seed did not write the row this spec is about and everything below
  // would be testing the wrong sprite.
  await page.goto(INHERITED);
  await expect(page.getByText(t('sprite.card.bylineUnknown'))).toBeVisible();

  await page.goto('/sign-in');
  await openAccount(page, CLAIMER, 'Claim Reader');

  // Waited for before navigating, and it is not decoration: `openAccount`
  // clicks « valider » on `/welcome` without awaiting the answer, so a `goto`
  // straight after aborts the rename in flight — and the byline this spec
  // asserts on further down would then carry the drawn name instead. The header
  // is where the new name lands first, so it is what says the write is through.
  // Scoped to the navigation, as `like.spec.ts` scopes it: the profile page
  // carries the same name in its heading.
  await expect(
    page.getByRole('navigation').getByRole('button', { name: 'Claim Reader' }),
  ).toBeVisible();

  await page.goto(INHERITED);

  const menu = page.getByRole('button', { name: t('common.more') });
  const claim = page.getByRole('menuitem', { name: t('sprite.claim.action') });

  // The question, and the answer that is not yes. « No » closes it and writes
  // nothing — a confirmation that only ever confirms is not one.
  await menu.click();
  await claim.click();

  const dialog = page.getByRole('alertdialog', {
    name: t('sprite.claim.title'),
  });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: t('sprite.claim.cancel') }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(t('sprite.card.bylineUnknown'))).toBeVisible();

  // …and now the answer that is.
  await menu.click();
  await claim.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: t('sprite.claim.confirm') }).click();

  // The byline is the whole of what a reader sees change, and it comes from the
  // refetch the mutation triggers rather than from anything patched on screen.
  await expect(dialog).toBeHidden();
  await expect(
    page.getByText(t('sprite.card.byline', { author: 'Claim Reader' })),
  ).toBeVisible();

  // And the drawing is theirs from here: the menu loses the item that opened
  // this and gains the two an author has. Both are read off the same row, so
  // this is also what proves the page is looking at the claimed sprite rather
  // than at a stale cache of it.
  await menu.click();
  await expect(claim).toBeHidden();
  await expect(
    page.getByRole('menuitem', { name: t('common.edit') }),
  ).toBeVisible();
  await expect(
    page.getByRole('menuitem', { name: t('common.delete') }),
  ).toBeVisible();
});

test('a guest is not offered it', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByRole('button', { name: t('auth.signIn.guest') }).click();
  await expect(page).toHaveURL('/');

  // A different drawing from the one above: that one has an author by now if
  // this file's first test has run, and a spec that depended on the order would
  // pass for the wrong reason. Any sprite does — what is asserted is that the
  // item is absent, and a guest is offered it on none of them.
  await page.goto('/');
  await page.getByRole('article').first().getByRole('link').click();

  await page.getByRole('button', { name: t('common.more') }).click();
  await expect(
    page.getByRole('menuitem', { name: t('sprite.claim.action') }),
  ).toBeHidden();
});
