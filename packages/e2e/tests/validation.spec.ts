import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';

/**
 * The sign-in form is the cheapest place to check this: it is public, and an
 * empty submit is rejected by the very schema the server validates with, so
 * nothing leaves the browser and no rate limit is spent.
 */
test('an invalid field is worded, announced and styled', async ({ page }) => {
  await page.goto('/sign-in');

  const email = page.getByLabel(t('auth.field.email'));
  const restingBorder = await email.evaluate(
    (node) => getComputedStyle(node).borderColor,
  );

  await page.getByRole('button', { name: t('auth.signIn.submit') }).click();

  await expect(page.getByText(t('common.invalidEmail'))).toBeVisible();
  await expect(page.getByText(t('common.required'))).toBeVisible();

  // Ark marks the control itself, and the design system keys its red border on
  // that attribute. Styling it off a React prop instead compiles, renders, and
  // silently never fires — the error text shows while the field stays grey.
  await expect(email).toHaveAttribute('data-invalid', '');
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  expect(
    await email.evaluate((node) => getComputedStyle(node).borderColor),
  ).not.toBe(restingBorder);
});
