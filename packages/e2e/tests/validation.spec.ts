import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';
import { becomes } from '#sign-in';

/**
 * `/welcome` is the cheapest place left to check this.
 *
 * It used to be the sign-in form, which was public and cost nothing: an empty
 * submit was refused by the very schema the server validates with, so nothing
 * left the browser. That form has no fields any more — one button, and the
 * round trip behind it. The name field a new account is offered is the nearest
 * thing to it: the same `Field` component, the same `zodValidator`, the same
 * schema on both sides of the wire, and a name that folds to nothing is refused
 * without a request.
 *
 * The account it opens is the price of getting there, and it is one redirect.
 */
test('an invalid field is worded, announced and styled', async ({ page }) => {
  const stamp = Date.now();

  await page.goto('/sign-in');
  await becomeNewAccount(page, stamp);

  const name = page.getByLabel(t('auth.field.name'));
  const restingBorder = await name.evaluate(
    (node) => getComputedStyle(node).borderColor,
  );

  // Two characters of punctuation: inside `NAME_MAX_LENGTH`, so the field takes
  // them, and folding to nothing at all — which is what `profileNameInput`
  // refuses and what `common.nameAddressable` is the sentence for.
  await name.fill('--');
  await page.getByRole('button', { name: t('welcome.submit') }).click();

  await expect(page.getByText(t('common.nameAddressable'))).toBeVisible();

  // Ark marks the control itself, and the design system keys its red border on
  // that attribute. Styling it off a React prop instead compiles, renders, and
  // silently never fires — the error text shows while the field stays grey.
  await expect(name).toHaveAttribute('data-invalid', '');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  // Polled rather than read once: the control carries `transition-colors`, so
  // the computed value the instant the error lands is still the colour it is
  // leaving. A single read races the transition and fails on the frame it
  // happens to catch.
  await expect
    .poll(() => name.evaluate((node) => getComputedStyle(node).borderColor))
    .not.toBe(restingBorder);
});

/**
 * As far as `/welcome`, and no further: `openAccount` would fill the field in
 * and submit it, which is the gesture this spec is about to get wrong on
 * purpose.
 */
async function becomeNewAccount(
  page: import('@playwright/test').Page,
  stamp: number,
): Promise<void> {
  await becomes({
    sub: `e2e-validation-${stamp}`,
    email: `e2e-validation-${stamp}@example.test`,
  });
  await page.getByRole('button', { name: t('auth.signIn.google') }).click();
  await expect(page).toHaveURL(/\/welcome/);
}
