import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';
import { saves } from '#studio';

/**
 * The door, where it now stands: behind the gesture rather than in front of it.
 *
 * Both of these used to be a spec about carrying an intent across a redirect.
 * A signed-out reader who clicked the heart was sent to `/sign-in` with the
 * sprite's id folded into `?like=`, and the fiche replayed it on the way back;
 * the studio was behind the same guard, so « draw a sprite » was a link to the
 * door. What is asserted here is that neither trip happens any more — the
 * session is opened under the click, and the page the reader was on is the page
 * they stay on.
 *
 * Two guest sign-ins, one per test, and both against a per-run budget: see the
 * table in the README before adding a third.
 */

test('a signed-out reader likes a sprite without leaving the page', async ({
  page,
}) => {
  await page.goto('/');
  // A drawing is voted on at its own address: the grid shows the sprite and its
  // title, and its one link is the way to the rest.
  await page.getByRole('article').first().getByRole('link').click();
  const address = page.url();

  // The page's only toggle — see the note in like.spec.ts. It is a toggle at
  // all, which is half the point: signed out this control used to be a link.
  const like = page.locator('article button[aria-pressed]');
  await expect(like).toHaveAttribute('aria-pressed', 'false');

  await like.click();

  // Voted, on the same address, with no round trip in between.
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(address);
  // And there is a session now, which nobody was asked for: on this page the
  // sign-in link only disappears once one is live.
  await expect(
    page.getByRole('link', { name: t('header.signIn') }),
  ).toBeHidden();

  // Put back, so the next run finds the seed's count where this one did. The
  // guest account it was cast from stays — every spec that opens one leaves it.
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', 'false');
});

test('a signed-out visitor draws and sets a sprite aside', async ({ page }) => {
  // Unique per run: the sprite outlives the test, as the account does.
  const title = `E2E guest ${Date.now()}`;

  await page.goto('/');
  // Signed out, and the header says so — which is what makes the next line an
  // assertion rather than a navigation.
  await expect(
    page.getByRole('link', { name: t('header.signIn') }),
  ).toBeVisible();
  await page
    .getByRole('banner')
    .getByRole('link', { name: t('header.newSprite') })
    .click();

  // The artboard, and not the door in front of it.
  await expect(page).toHaveURL(/\/sprites\/new$/);

  // Set aside rather than published: an untouched canvas is refused nothing
  // here — `sprite_pixels_unique` holds published drawings only — so this spec
  // needs no drawing of its own to stay repeatable. What it is about is which
  // press opens the session, and the press is the button on the page — the two
  // fields are asked for after it, in the dialog it opens.
  await saves(page, {
    press: t('newSprite.submitDraft'),
    title,
    category: t('sprite.category.objects'),
  });

  // Saved, and landed on the page of the account the save just opened: the
  // whole of what the session cost the visitor is this button.
  await expect(page).toHaveURL(/\/u\//);
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(
    page.getByText(t('sprite.status.draft'), { exact: true }).first(),
  ).toBeVisible();
});
