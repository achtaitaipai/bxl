import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';

test('continuing as guest signs the visitor in', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByRole('button', { name: t('auth.signIn.guest') }).click();

  // Landing on the home page only happens through the mutation's onSuccess,
  // so the URL alone says the API accepted the sign-in...
  await expect(page).toHaveURL('/');
  // ...and the header corroborates it: on this page the sign-in link only
  // disappears once a session is live. The assertion above is what makes that
  // true — the link is also absent on `/sign-in` itself, where it would point
  // at the page under it, so it is the landing that gives this its meaning.
  await expect(
    page.getByRole('link', { name: t('header.signIn') }),
  ).toBeHidden();
});

test('the guest notice shows once, and stays closed for the day', async ({
  page,
}) => {
  await page.goto('/sign-in');
  await page.getByRole('button', { name: t('auth.signIn.guest') }).click();
  await expect(page).toHaveURL('/');

  // The notice itself, and not merely its wording: `role="status"` is what
  // carries it to a screen reader, and it sits on a band the component keeps
  // mounted and empty so that filling it is a change the region can announce.
  // Selecting through the role is what would fail if that band moved.
  const notice = page.getByRole('status').filter({
    hasText: t('auth.guest.notice.title'),
  });
  await expect(notice).toBeVisible();

  await notice.getByRole('button', { name: t('common.close') }).click();
  await expect(notice).toBeHidden();

  // The point of the day it stays quiet: a reload is not a second chance to
  // ask. `localStorage` is what carries that across, so this is also what
  // proves the stamp was written rather than merely held in state.
  await page.reload();
  await expect(
    page.getByRole('link', { name: t('header.signIn') }),
  ).toBeHidden();
  await expect(notice).toBeHidden();
});
