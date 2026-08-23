import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';
import { ficheDialog } from '#studio';

// The like and fork counts are the seed's, so their controls are found by the
// shape of their accessible name rather than by its value — the same regex
// idiom the feed's own count uses. Both the plural and the singular wording,
// since a sprite with one of either is named by the other key.
const countName = (plural: string, one: string) =>
  new RegExp(`^(${plural}|${one})$`);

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
    // Exact: « 0 likes » is the control beside this one — it opens the list of
    // who liked — and Playwright matches a name as a substring.
    await expect(
      page.getByRole('button', { name: t('sprite.like.add'), exact: true }),
    ).toBeVisible();
  });

  test('comes back to the feed it was opened from, where it was left', async ({
    page,
  }) => {
    // A feed the reader has ordered for themselves, and a place in it that is
    // not the top: the two halves of « as I left it ». Neither of them is on
    // the fiche's own address — the way back rides on the history entry the
    // click created, and the row rides on the scroll cache the router keys by
    // address. See `useBackTo` and `getScrollRestorationKey`.
    await page.goto('/?sort=recent');

    // Far enough down to have asked for a second page, so what comes back has
    // to be the whole of what was loaded rather than the first twenty.
    //
    // In notches, and until the count moves rather than once: the next page is
    // asked for by a sentinel coming into view, and a single wheel of 2000
    // lands short of it on a viewport that makes the grid taller than one
    // gesture — twenty tiles, never twenty-one, on every CI run since the test
    // was written. `expect.poll` re-runs its whole body, so each attempt
    // scrolls further than the last. What is asserted is that a second page
    // arrives at all, not that any particular gesture is what fetches it.
    await expect
      .poll(
        async () => {
          await page.mouse.wheel(0, 600);
          return page.getByRole('article').count();
        },
        { timeout: 15_000 },
      )
      .toBeGreaterThan(20);

    // Set rather than scrolled to: what is compared on the way back is a
    // number, and it has to be one that nothing between here and the click can
    // move — a page landing under the reader, a cell brought into view. Read
    // back rather than assumed, since a grid ten columns wide is only a few
    // rows tall and the ask is clamped to what there is.
    await page.evaluate(() => window.scrollTo(0, 4000));
    const left = await page.evaluate(() => window.scrollY);
    expect(left).toBeGreaterThan(0);

    // …which is also why the cell followed is one already on screen, clear of
    // the pinned strip: a click that has to scroll first leaves from somewhere
    // else than where it was measured.
    const onScreen = await page.evaluate(() =>
      [...document.querySelectorAll('article')].findIndex(
        (cell) => cell.getBoundingClientRect().top > 200,
      ),
    );
    await page.getByRole('article').nth(onScreen).getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // Nothing of the reader's own browsing is in the address they might share.
    expect(new URL(page.url()).search).toBe('');

    await page.getByRole('link', { name: t('common.back') }).click();

    await expect(page).toHaveURL('/?sort=recent');
    // Polled: the grid has to be drawn at its full height before the scroll can
    // land, which is the cached pages doing their half of the work.
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(left);
  });

  test('offers the vote to a signed-out reader, on the page', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('article').first().getByRole('link').click();

    // One shape in every state: a toggle, pressed by nobody, and ready to be
    // pressed. It used to be a link to `/sign-in` carrying the sprite's id in
    // `?like=`, replayed on the way back — a page and a redirect to arrive at
    // the same vote. The session is opened under the click now.
    const like = page.locator('article button[aria-pressed]');
    await expect(like).toBeEnabled();
    await expect(like).toHaveAttribute('aria-pressed', 'false');
    // …and the link it used to be is nowhere on the page. Scoped by the name
    // of the gesture rather than by the destination: the header offers sign-in
    // on every screen, and always did — what changed is that the heart no
    // longer sends anybody there.
    await expect(
      page.getByRole('link', { name: t('sprite.like.add'), exact: true }),
    ).toHaveCount(0);
    // Not pressed here: this describe is signed out throughout and spends
    // nothing against the limiter. What the press does is
    // `guest-intent.spec.ts`.
  });

  test('hands its drawing to the editor', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('article').first().getByRole('link').click();

    // The drawing travels in the URL rather than as an id, so the editor opens
    // on it without a second read — 64 characters of palette digits and
    // transparency, which is the format `spritePixels` accepts. The title and
    // the category ride along, which is what fills in the form under the
    // artboard. And the id, which is the whole of what makes the fork
    // countable: the drawing fills the artboard, this is what the new sprite
    // records itself as coming from.
    const start = page.getByRole('link', {
      name: t('sprite.detail.duplicate'),
    });
    await expect(start).toHaveAttribute(
      'href',
      /^\/sprites\/new\?sprite=[-0-9]{64}&title=[^&]+&category=[a-z-]+&from=[0-9a-f-]{36}$/,
    );
    const address = (await start.getAttribute('href')) ?? '';

    await start.click();

    // Straight onto the artboard, signed out. This used to land on
    // `/sign-in?redirect=<the whole address>`: the studio was behind the guard,
    // so taking a drawing up meant a page in between, and the drawing had to be
    // smuggled through it or the visitor came back to an empty canvas. Nothing
    // is in between now.
    await expect(page).toHaveURL(address);
    // Opened on what the fiche handed over, which is what says the artboard is
    // the real one and not a screen that merely has the address: the title
    // comes over with the drawing, a fork being a version of something.
    //
    // The value it was handed rather than « not empty »: the studio fills a
    // title it was given nothing for with a suggestion of its own, so a blank
    // canvas passes that test too. What is asserted is that this one came off
    // the fiche. Present for certain — the `href` above says `title=[^&]+`.
    //
    // Read in the dialog a press opens rather than on the page: the studio is
    // the artboard and nothing else, and the title is asked for at the moment
    // a save is gestured. Opened and left — this spec ends here, and the
    // gesture is not the one under test.
    const handedOver = new URL(page.url()).searchParams.get('title');
    await page
      .getByRole('button', { name: t('newSprite.submitDraft'), exact: true })
      .click();
    await expect(
      ficheDialog(page).getByLabel(t('sprite.form.title')),
    ).toHaveValue(handedOver ?? '');
  });

  test('opens the list of who liked it, signed out', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('article').first().getByRole('link').click();

    // The count is a control of its own beside the heart — the heart is what a
    // signed-out visitor is sent to sign-in by, this is not. It shows a bare
    // number and carries « n likes » as its name, which is also what titles
    // the dialog; the number is the seed's, so both are read off the button
    // rather than spelled out here.
    const count = page.getByRole('button', {
      name: countName(
        t('sprite.like.count', { count: '\\d+' }),
        t('sprite.like.countOne', { count: '\\d+' }),
      ),
    });
    const name = (await count.getAttribute('aria-label')) ?? '';
    await count.click();

    await expect(page.getByRole('dialog', { name })).toBeVisible();
  });

  test('opens what was drawn out of it, and closes on following one', async ({
    page,
  }) => {
    // The one seed sprite two others were started from. Duplicated from
    // `packages/seed/src/data/sprites.ts` — this tier takes `@repo/i18n` and
    // `@repo/env` and nothing else — so keep the two in step, the same
    // arrangement `like.spec.ts` has with the demo account.
    await page.goto('/s/checkerboard');

    await page
      .getByRole('button', {
        name: countName(
          t('sprite.fork.count', { count: '\\d+' }),
          t('sprite.fork.countOne', { count: '\\d+' }),
        ),
      })
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // A fork is shown as the drawing it is, in the same cell the home's grid is
    // built from — so following one is following its title.
    const fork = dialog.getByRole('link').first();
    const title = (await fork.textContent()) ?? '';
    await fork.click();

    await expect(
      page.getByRole('heading', { level: 1, name: title }),
    ).toBeVisible();
    // Both fiches are the same route, so nothing remounts on the way and the
    // dialog is left holding its own state — it has to close itself.
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('leads back to the drawing a fork was started from', async ({
    page,
  }) => {
    // « Ghost » is the seed's fork of « Smile », duplicated from
    // `packages/seed/src/data/sprites.ts` for the reason the test above gives.
    await page.goto('/s/ghost');

    await page
      .getByRole('link', {
        name: t('sprite.fork.parent', { title: 'Smile' }),
      })
      .click();

    await expect(page).toHaveURL('/s/smile');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Smile' }),
    ).toBeVisible();

    // And the original's own way out comes back to the fork it was opened from,
    // rather than to the home — the link carries the way back on the history
    // entry it creates, like a cell of a grid does.
    await page.getByRole('link', { name: t('common.back') }).click();

    await expect(page).toHaveURL('/s/ghost');
  });

  test('says nothing of a parentage on a drawing that has none', async ({
    page,
  }) => {
    // « Checkerboard » is what the forks above were drawn out of, and was itself
    // drawn from an empty artboard.
    await page.goto('/s/checkerboard');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Checkerboard' }),
    ).toBeVisible();
    // The wording without a title in it, which `getByRole` matches as a
    // substring: what is asserted is that no link on the page is that line at
    // all, whichever drawing it might have named.
    await expect(
      page.getByRole('link', {
        name: t('sprite.fork.parent', { title: '' }).trim(),
      }),
    ).toHaveCount(0);
  });

  test('offers the drawing at four sizes', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('article').first().getByRole('link').click();

    // Behind « ⋯ » now rather than behind its own button: download shares one
    // menu with share, copy link and report — see `SpriteMenu`. And behind one
    // word inside it, since four sizes of the same file are one verb rather
    // than four things to do.
    await page.getByRole('button', { name: t('common.more') }).click();
    await page
      .getByRole('menuitem', { name: t('sprite.detail.download') })
      .click();

    // The native size is the one worth pinning: it is the file nothing else in
    // the app offers, and the one a menu of a single « download » never
    // gave. Located by the words beside the number rather than by « 8 px »,
    // which is a substring of « 128 px » two rows below it.
    await expect(
      page.getByRole('menuitem', { name: t('sprite.detail.downloadNative') }),
    ).toBeVisible();
    // The four sizes, counted by the unit they share rather than by the whole
    // menu: the items beside them are not downloads, and a total would have to
    // be revised every time the menu gains a verb. The unit comes off `t()`
    // like every other selector here, so a copy change breaks this at the
    // commit that makes it.
    const sizeUnit = t('sprite.detail.downloadSize', { size: '' }).trim();
    await expect(
      page.getByRole('menuitem', { name: new RegExp(`\\d+\\s*${sizeUnit}`) }),
    ).toHaveCount(4);
  });

  test('is the app’s own 404 when nobody claimed the address', async ({
    page,
  }) => {
    // One segment, so it matches `$slug` rather than falling off the tree —
    // and it still has to read as the not-found screen.
    await page.goto('/s/nothing-at-all');

    await expect(
      page.getByRole('heading', { level: 1, name: t('notFound.title') }),
    ).toBeVisible();
  });
});
