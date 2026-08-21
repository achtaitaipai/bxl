import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';
import { openAccount } from '#sign-in';

// Its own account rather than one of the seed's: the demo accounts have no
// credential behind them any more — Google is the only door and a seed cannot
// walk through it — so they are bylines to read, never sessions to hold. What
// this spec needs is any reader with a vote, and opening one costs a redirect.
const READER = {
  sub: 'e2e-like-reader',
  email: 'e2e-like-reader@example.test',
};

// The like and fork counts are the seed's, so their controls are found by the
// shape of their accessible name rather than by its value — the same regex
// idiom the feed's own count uses. Both the plural and the singular wording,
// since a sprite with one like is named by the other key.
const countName = (plural: string, one: string) =>
  new RegExp(`^(${plural}|${one})$`);

test('a signed-in reader can like and unlike a sprite', async ({ page }) => {
  await page.goto('/sign-in');
  await openAccount(page, READER, 'Like Reader');

  // The header names the menu after the reader — see `accountName` in
  // `app-header.tsx`. Scoped to the navigation, because the profile page this
  // lands on carries the same name in its heading.
  await expect(
    page.getByRole('navigation').getByRole('button', { name: 'Like Reader' }),
  ).toBeVisible();

  await page.goto('/');
  // A drawing is voted on at its own address: the grid on the home shows the
  // sprite and its title, and its one link is the way to the rest.
  await page.getByRole('article').first().getByRole('link').click();

  // Toggled from whatever it finds rather than from an assumed state. A brand
  // new account has voted on nothing, so this reads false today — and the spec
  // does not depend on that, because what it is about is the round trip, not
  // the starting point.
  //
  // Found by the attribute rather than by a role and a name: the control is the
  // page's only toggle, and its name follows what pressing it would do — which
  // is exactly what the assertions below are about to move.
  const like = page.locator('article button[aria-pressed]');
  await expect(like).toBeVisible();
  const wasPressed = (await like.getAttribute('aria-pressed')) === 'true';

  // Opened before the vote as well as after, which is the whole point: the list
  // of who liked is fetched once and cached, and a vote that only patches the
  // sprite leaves it holding the answer from before. Opening it for the first
  // time afterwards would fetch it fresh and see nothing wrong.
  const count = page.getByRole('button', {
    name: countName(
      t('sprite.like.count', { count: '\\d+' }),
      t('sprite.like.countOne', { count: '\\d+' }),
    ),
  });
  const dialog = page.getByRole('dialog');
  await count.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', String(!wasPressed));
  // The name rather than the tooltip: on the fiche the control shows no
  // number, so what it is called *is* what pressing it would do.
  await expect(like).toHaveAttribute(
    'aria-label',
    wasPressed ? t('sprite.like.add') : t('sprite.like.remove'),
  );

  // The number and the list behind it have to agree. Counted rather than
  // named: who else the seed had like this sprite is its business.
  const total = Number(await count.textContent());
  await count.click();
  await expect(dialog).toBeVisible();

  // Agreeing about the whole list, not about its first page: the dialog is
  // paginated, so a sprite with more likes than one page holds would have made
  // this pass on a list it had only half read. Walked to the end by the foot
  // rather than measured against the page size, which is `SPRITE_PAGE_SIZE` in
  // `@repo/contract` — a package this one deliberately does not depend on.
  const rows = dialog.getByRole('listitem');
  const more = dialog.getByRole('button', { name: t('common.showMore') });

  // The first page before anything is counted: the dialog opens on « chargement
  // en cours », and a count taken then is nought — which reads as « there must
  // be another page » and sends the loop below after a foot that is not there.
  await expect(rows.first()).toBeVisible();

  for (
    let shown = await rows.count();
    shown < total;
    shown = await rows.count()
  ) {
    await more.click();
    await expect.poll(() => rows.count()).toBeGreaterThan(shown);
  }

  await expect(rows).toHaveCount(total);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Back to where it started, so the next run finds the same fixture.
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', String(wasPressed));
  await expect(like).toHaveAttribute(
    'aria-label',
    wasPressed ? t('sprite.like.remove') : t('sprite.like.add'),
  );
});
