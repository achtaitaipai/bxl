import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';

// One of the run's two sign-ups (like-replay.spec.ts has the other) — Better
// Auth allows five a minute, per IP, and locally every client shares the same
// bucket. The whole lifecycle rides on it rather than signing in again: the
// joke it publishes is the only one this account owns, so editing and deleting
// it needs no fixture of its own and leaves the database as it was found.
test('a new account can sign up, publish, edit and delete a joke', async ({
  page,
}) => {
  // Unique per run: the account outlives the test, and a second run must not
  // collide with the first on the email.
  const stamp = Date.now();
  const email = `e2e-${stamp}@example.test`;
  const title = `Blague e2e ${stamp}`;

  await page.goto('/sign-up');
  // Substring matching, which is `getByLabel`'s default: Ark appends a required
  // indicator to the label text.
  await page.getByLabel(t('auth.field.name')).fill('Ada e2e');
  await page.getByLabel(t('auth.field.email')).fill(email);
  await page.getByLabel(t('auth.field.password')).fill('e2e-password');
  await page.getByRole('button', { name: t('auth.signUp.submit') }).click();

  // Sign-up lands on /my-jokes, and the header only grows its account menu once
  // there is a session. The trigger is named after the signed-in address, so
  // asserting on it says whose session it is and not merely that there is one.
  await expect(page).toHaveURL(/\/my-jokes$/);
  const account = page.getByRole('navigation').getByRole('button', {
    name: email,
  });
  await expect(account).toBeVisible();

  // Sign-out sits behind that menu, in a portal: nothing of it is in the DOM
  // until the trigger is opened. Opened here rather than at the end, where the
  // session is still needed — the point is that the way out exists.
  await account.click();
  await expect(
    page.getByRole('menuitem', { name: t('header.signOut') }),
  ).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: t('header.newJoke') }).click();
  await expect(page).toHaveURL(/\/jokes\/new$/);

  await page.getByLabel(t('joke.form.title')).fill(title);
  await page
    .getByLabel(t('joke.form.content'))
    .fill('Pourquoi écrire des tests e2e ? Parce que le reste ment.');
  await page.getByRole('button', { name: t('newJoke.submit') }).click();

  await expect(page).toHaveURL(/\/my-jokes$/);
  await expect(page.getByRole('heading', { name: title })).toBeVisible();

  // The card for the joke just published. The account is one run old, so it
  // owns nothing else, but scoping says what the clicks are aimed at.
  const card = (name: string) =>
    page.getByRole('article').filter({ hasText: name });

  await card(title)
    .getByRole('link', { name: t('common.edit') })
    .click();
  await expect(page).toHaveURL(/\/jokes\/[^/]+\/edit$/);

  const editedTitle = `${title} (corrigée)`;
  await page.getByLabel(t('joke.form.title')).fill(editedTitle);
  await page.getByRole('button', { name: t('editJoke.submit') }).click();

  await expect(page).toHaveURL(/\/my-jokes$/);
  await expect(page.getByRole('heading', { name: editedTitle })).toBeVisible();

  await card(editedTitle)
    .getByRole('link', { name: t('common.edit') })
    .click();
  await expect(page).toHaveURL(/\/jokes\/[^/]+\/edit$/);

  // Deleted from the edit page on purpose: there the control sits inside the
  // form, and arming it must not submit the form it is nested in. A button
  // with no explicit type does, which saves the joke and navigates away — the
  // confirmation below would then never be there to click.
  await page.getByRole('button', { name: t('common.delete') }).click();
  await page
    .getByRole('button', { name: t('joke.form.deleteConfirm') })
    .click();

  await expect(page).toHaveURL(/\/my-jokes$/);
  await expect(page.getByRole('heading', { name: editedTitle })).toBeHidden();
});
