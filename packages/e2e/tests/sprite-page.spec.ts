import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';

// Signed out throughout, so this spec costs nothing against the rate limiter —
// which is the point of the page as much as it is a convenience: a slug is what
// an author hands around, and whoever follows it has no session.
test.describe('a sprite at its own address', () => {
  test('is reached by following a sprite from the feed', async ({ page }) => {
    await page.goto('/');

    const tile = page.getByRole('article').first();
    // `textContent` rather than `innerText`: the title is set in capitals by CSS
    // on both pages, and what is compared below is the accessible name, which is
    // the source text on either side of the navigation.
    const title =
      (await tile.getByRole('heading', { level: 2 }).textContent()) ?? '';

    // The grid shows the drawing, not the address, so the address is read off
    // the cell's one link — the title under the drawing, which is what names it
    // — and asserted as itself rather than as the shape of a slug, which any
    // page of the app would satisfy.
    const link = tile.getByRole('link', { name: title, exact: true });
    const address = (await link.getAttribute('href')) ?? '';

    await link.click();

    await expect(page).toHaveURL(address);
    await expect(
      page.getByRole('heading', { level: 1, name: title }),
    ).toBeVisible();
    // The drawing, at the size the feed's thumbnail cannot give it.
    await expect(page.getByRole('img', { name: title })).toBeVisible();
  });

  test('opens straight from a typed address', async ({ page }) => {
    await page.goto('/');
    // A cell of the grid carries one link, whatever the sprite is called — see
    // the test above, which is the one that pins what it is named after.
    await page.getByRole('article').first().getByRole('link').click();

    const address = new URL(page.url()).pathname;

    // A fresh load rather than a client-side navigation: a shared link arrives
    // with no router state behind it, and the loader is what has to answer.
    await page.goto(address);

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByTitle(t('sprite.like.signIn'))).toBeVisible();

    // What the stranger who followed the link is allowed to do with the drawing,
    // which is half of what publishing means and the half nothing else on the
    // page says. The address is matched rather than imported from
    // `@repo/contract`: this tier takes `@repo/i18n` and `@repo/env` and nothing
    // else, and what it has to pin is that the reader is handed a way out to the
    // deed itself.
    await expect(
      page.getByRole('link', { name: t('sprite.detail.license') }),
    ).toHaveAttribute('href', /^https:\/\/creativecommons\.org\//);
  });

  test('sends a signed-out reader to sign-in, and back again', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('article').first().getByRole('link').click();

    // Signed out the like control is a link rather than a disabled button, and
    // it carries the way back in `?redirect=` — the fiche is the only page that
    // offers it, the grid showing a drawing and its title and nothing else.
    await page.getByTitle(t('sprite.like.signIn')).click();

    await expect(page).toHaveURL(/\/sign-in\?.*redirect=/);
    await expect(
      page.getByRole('button', { name: t('auth.signIn.submit') }),
    ).toBeVisible();
  });

  test('hands its drawing to the editor, through sign-in if need be', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('article').first().getByRole('link').click();

    // The drawing travels in the URL rather than as an id, so the editor opens
    // on it without a second read — 64 characters of palette digits and
    // transparency, which is the format `spritePixels` accepts.
    const start = page.getByRole('link', {
      name: t('sprite.detail.duplicate'),
    });
    await expect(start).toHaveAttribute(
      'href',
      /^\/sprites\/new\?sprite=[-0-9]{64}$/,
    );
    const address = (await start.getAttribute('href')) ?? '';

    await start.click();

    // Signed out, so the guard on `_authenticated` steps in — and what it hands
    // sign-in has to be the whole address, drawing included, or the visitor
    // comes back to an empty artboard.
    await expect(page).toHaveURL(
      `/sign-in?redirect=${encodeURIComponent(address)}`,
    );
  });

  test('is the app’s own 404 when nobody claimed the address', async ({
    page,
  }) => {
    // One segment, so it matches `$slug` rather than falling off the tree —
    // and it still has to read as the not-found screen.
    await page.goto('/rien-du-tout');

    await expect(
      page.getByRole('heading', { level: 1, name: t('notFound.title') }),
    ).toBeVisible();
  });
});
