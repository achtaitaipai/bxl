import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';

// One of the run's two guest sign-ins; /sign-in/anonymous allows five a
// minute for the whole process.
test('a like clicked while signed out is pushed after signing in', async ({
  page,
}) => {
  await page.goto('/');

  // Signed out the like control is a link to /sign-in, recognisable by its
  // tooltip; clicking it is the intent the round trip must not lose.
  await page
    .getByRole('article')
    .first()
    .getByTitle(t('sprite.like.signIn'))
    .click();
  await expect(page).toHaveURL(/\/sign-in/);

  await page.getByRole('button', { name: t('auth.signIn.guest') }).click();

  // Back on the feed, the same card's control is a pressed toggle: the click
  // from before the sign-in reached the server without being repeated.
  const like = page.getByRole('article').first().getByRole('button').first();
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  // And the marker is consumed — a reload must not like anything again.
  await expect(page).toHaveURL('/');
});

// One of the run's two sign-ups (publish.spec.ts has the other); the limit is
// five a minute, per IP, and locally every client shares the same bucket.
test('the like survives switching from sign-in to sign-up', async ({
  page,
}) => {
  // Unique per run: the account outlives the test — same convention as
  // publish.spec.ts.
  const stamp = Date.now();

  await page.goto('/');
  await page
    .getByRole('article')
    .first()
    .getByTitle(t('sprite.like.signIn'))
    .click();

  // Choosing to sign up instead must carry the return address along — the
  // footer link forwards `?redirect=`, and the like marker inside it.
  await page
    .getByRole('link', { name: t('auth.signIn.createAccount') })
    .click();
  await expect(page).toHaveURL(/\/sign-up\?/);

  await page.getByLabel(t('auth.field.name')).fill('Ada replay');
  await page
    .getByLabel(t('auth.field.email'))
    .fill(`e2e-like-${stamp}@example.test`);
  await page.getByLabel(t('auth.field.password')).fill('e2e-password');
  await page.getByRole('button', { name: t('auth.signUp.submit') }).click();

  // With a redirect in hand the sign-up bypasses its /my-sprites default and
  // honours the interrupted action instead.
  const like = page.getByRole('article').first().getByRole('button').first();
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL('/');
});
