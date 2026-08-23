import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { t } from '@repo/i18n';

/**
 * The dialog the studio asks its two fields in.
 *
 * The title and the category are no longer written at the top of the artboard:
 * the screen is the drawing and a row of buttons, and the fiche is asked for at
 * the moment one of those buttons is pressed. Named by the heading it carries,
 * which is one of two — the gesture that publishes says so there.
 */
export function ficheDialog(page: Page, publishes = false): Locator {
  return page.getByRole('dialog', {
    name: publishes
      ? t('sprite.form.publishTitle')
      : t('sprite.form.saveTitle'),
  });
}

/**
 * Drawing to a close: the button on the page, the two fields the dialog it
 * opens asks for, then the button that sends them.
 *
 * The order is the point, and why it is written once rather than in every spec
 * that ends with a sprite — press first, fill in after. The specs that assert
 * something *between* those steps do it by hand instead; see `publish.spec.ts`,
 * which is about what the dialog opens on.
 *
 * `exact`, because the edit screen's two buttons are « Save » and « Save and
 * publish »: a name matched as a substring reaches both.
 */
export async function saves(
  page: Page,
  {
    press,
    title,
    category,
    publishes = false,
  }: {
    /** The word on the button that ends the screen, as `t()` gives it. */
    press: string;
    title: string;
    /** The category's wording, which is what a `<select>` is driven by. */
    category: string;
    /** Whether that button is the one nothing takes back. */
    publishes?: boolean;
  },
): Promise<void> {
  await page.getByRole('button', { name: press, exact: true }).click();

  const dialog = ficheDialog(page, publishes);
  await expect(dialog).toBeVisible();

  await dialog.getByLabel(t('sprite.form.title')).fill(title);
  await dialog
    .getByLabel(t('sprite.form.category'))
    .selectOption({ label: category });

  // The word on the dialog's own button is the gesture's, except where the
  // gesture is final — publishing names its finality rather than repeating the
  // button that opened this.
  await dialog
    .getByRole('button', {
      name: publishes ? t('sprite.publish.confirmSubmit') : press,
      exact: true,
    })
    .click();
}
