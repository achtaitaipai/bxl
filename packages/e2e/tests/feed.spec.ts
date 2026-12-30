import { expect, test, type Page } from '@playwright/test';
import { t } from '@repo/i18n';

// The labels come from the wording the app renders, so a copy change breaks
// these at the same commit it breaks the page — rather than a week later.
test.describe('the public feed', () => {
  test('renders the seeded sprites signed out', async ({ page }) => {
    await page.goto('/');

    // The line under the header says what the grid is narrowed to, so the
    // page's own heading is there for the document rather than for the eye.
    await expect(
      page.getByRole('heading', { level: 1, name: t('home.title') }),
    ).toBeAttached();
    // …and the first thing that line says is how many there are. The number is
    // the seed's and changes with it, so what is pinned here is the sentence:
    // the wording with a digit where the count goes.
    await expect(
      page.getByText(new RegExp(t('home.count', { count: '\\d+' }))).first(),
    ).toBeVisible();
    // A cell of the grid is an <article> with the title as its heading.
    const tile = page.getByRole('article').first();
    await expect(tile).toBeVisible();
    // …and the drawing itself, which `SpriteView` renders as an <svg role="img">
    // named after the sprite. Asserted here rather than in a spec of its own:
    // this one is signed out, so it costs nothing against the rate limiter.
    await expect(tile.getByRole('img')).toBeVisible();
    // The two of them and nothing else: a cell is a drawing and a title, and
    // the one link it carries is the way to everything the grid leaves out.
    await expect(tile.getByRole('link')).toHaveCount(1);
  });

  test('draws the grid at the size the URL asks for', async ({ page }) => {
    await page.goto('/');

    // Four steps at the foot of the sidebar, each a toggle named after what it
    // draws — the desktop viewport this runs at is wide enough for the column.
    const sizes = page.getByRole('group', { name: t('home.sizeLabel') });
    // Four, and exactly one of them pressed — which is what says the group
    // holds a choice rather than a list of things to do.
    await expect(sizes.getByRole('button')).toHaveCount(4);
    await expect(
      sizes.getByRole('button', { pressed: true }),
    ).toHaveAccessibleName(t('home.size.medium'));

    // The last step is « one sprite per row », and picking it says so in the
    // address — a layout worth choosing is worth handing to someone else.
    await sizes
      .getByRole('button', { name: t('home.size.full'), exact: true })
      .click();

    await expect(page).toHaveURL(/[?&]size=full/);
    await expect(
      sizes.getByRole('button', { pressed: true }),
    ).toHaveAccessibleName(t('home.size.full'));

    // One column, and the drawing no taller than what the viewport has left:
    // the reader asked for one sprite per row, not for one per scroll.
    const viewport = page.viewportSize();
    const drawing = await page
      .getByRole('article')
      .first()
      .getByRole('img')
      .boundingBox();
    expect(drawing?.height ?? Infinity).toBeLessThan(viewport?.height ?? 0);

    // …and the rows snap, which at this step alone they do. Read off the
    // document rather than off the list: snapping is a property of the scroller,
    // and the scroller being the document is the whole reason the grid has to
    // reach outside its own markup for it.
    const snapType = () =>
      page.evaluate(
        () => getComputedStyle(document.documentElement).scrollSnapType,
      );
    await expect(page.locator('html')).toHaveAttribute('data-snap', '');
    expect(await snapType()).toBe('y mandatory');

    // And back to the default, which the address writes by leaving it out — as
    // with the ordering.
    await sizes
      .getByRole('button', { name: t('home.size.medium'), exact: true })
      .click();

    await expect(page).not.toHaveURL(/[?&]size=/);
    // And a grid of thumbnails does not snap at all: a row of nine of them is a
    // couple of centimetres tall, and coming to rest on one every few pixels
    // takes the scroll away from the reader for a landing they never asked to
    // have tidied.
    await expect(page.locator('html')).not.toHaveAttribute('data-snap', '');
    expect(await snapType()).toBe('none');
  });

  test('opens the snapping step without scrolling itself', async ({ page }) => {
    await page.goto('/?size=full');
    await expect(page.getByRole('article').first()).toBeVisible();

    // `mandatory` means the document has to rest on a snap position, and it
    // takes the nearest one the moment the grid asks for snapping — so a page
    // whose first row comes to rest anywhere but the top of the document opens
    // already scrolled, before the reader has touched anything. Waited out
    // rather than polled: what is asserted is that nothing moves, and a poll
    // would agree with that on its first read whatever happened next.
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('filters by category through the URL', async ({ page }) => {
    await page.goto('/');

    // The categories are a group in the sidebar, the one in force pressed —
    // « all of them » to begin with.
    const categories = page.getByRole('group', {
      name: t('home.filterLabel'),
    });
    await expect(
      categories.getByRole('button', { pressed: true }),
    ).toHaveAccessibleName(t('home.filterAllCategories'));

    await categories
      .getByRole('button', { name: t('sprite.category.tiles'), exact: true })
      .click();

    await expect(page).toHaveURL(/[?&]category=tiles/);
    // Chosen, and still chosen after the navigation it caused: the value is
    // read back from the URL rather than kept beside it.
    await expect(
      categories.getByRole('button', { pressed: true }),
    ).toHaveAccessibleName(t('sprite.category.tiles'));
    await expect(page.getByRole('article').first()).toBeVisible();

    // …and the way back out of it is at the foot of the sidebar, appearing only
    // once there is something to clear.
    await page
      .getByRole('button', { name: t('home.filtersReset'), exact: true })
      .click();

    await expect(page).not.toHaveURL(/[?&]category=/);
    await expect(
      categories.getByRole('button', { pressed: true }),
    ).toHaveAccessibleName(t('home.filterAllCategories'));
  });

  test('orders through the URL, and shuffles with a seed', async ({ page }) => {
    await page.goto('/');

    // A group in the sidebar like the categories, the ordering in force pressed.
    const sort = page.getByRole('group', { name: t('home.sortLabel') });
    const pick = (ordering: string) =>
      sort.getByRole('button', { name: ordering, exact: true }).click();
    const reshuffle = sort.getByRole('button', {
      name: t('home.reshuffle'),
      exact: true,
    });

    // Anything but « recent »: that one is the default, and the
    // address writes it by leaving it out — there would be nothing to assert.
    await pick(t('home.sort.likes'));

    await expect(page).toHaveURL(/[?&]sort=likes/);
    await expect(
      sort.getByRole('button', { pressed: true }),
    ).toHaveAccessibleName(t('home.sort.likes'));
    await expect(page.getByRole('article').first()).toBeVisible();

    await pick(t('home.sort.random'));

    // The shuffle is in the address too — without it the second page of the
    // feed would be dealt from a different order than the first.
    await expect(page).toHaveURL(/[?&]sort=random/);
    await expect(page).toHaveURL(/[?&]seed=\d+/);
    await expect(page.getByRole('article').first()).toBeVisible();

    // …and a second shuffle stands beside « at random », and only while it is
    // the sort: re-picking the ordering already in force fires nothing, so
    // redrawing needs a control of its own.
    const seed = new URL(page.url()).searchParams.get('seed');
    await reshuffle.click();

    await expect(page).not.toHaveURL(new RegExp(`[?&]seed=${seed}(&|$)`));
    await expect(page).toHaveURL(/[?&]seed=\d+/);
    await expect(page.getByRole('article').first()).toBeVisible();

    await pick(t('home.sort.color'));

    await expect(page).toHaveURL(/[?&]sort=color/);
    await expect(
      sort.getByRole('button', { pressed: true }),
    ).toHaveAccessibleName(t('home.sort.color'));
    // And the shuffle goes with the sort that read it.
    await expect(reshuffle).toBeHidden();
    // The shuffle is left behind on the way out of « at random »: it means
    // nothing to the other sorts, and carrying it would split their cache in
    // two for a value none of them reads.
    await expect(page).not.toHaveURL(/[?&]seed=/);
    await expect(page.getByRole('article').first()).toBeVisible();
  });

  test('searches as the reader types, accents aside', async ({ page }) => {
    await page.goto('/?sort=likes');

    // The service that reads the drawings is not part of this stack, so what is
    // driven here is the search on titles — which is also what production falls
    // back to without it.
    const search = visibleSearch(page);
    const sort = page.getByRole('group', { name: t('home.sortLabel') });
    const clear = page.getByRole('button', {
      name: t('home.searchClear'),
      exact: true,
    });

    // « Café » is one of the seeded sprites — see `packages/seed`. The title
    // is data rather than wording, which is why it is written out here and not
    // read from `@repo/i18n` like every selector around it. Typed without its
    // accent and found anyway: both sides are folded the same way.
    await search.fill('cafe');

    // Nothing validates it: the pause does, and the wall follows.
    await expect(page).toHaveURL(/[?&]q=cafe/);
    await expect(
      page.getByRole('article').getByRole('heading', { name: 'Café' }),
    ).toBeVisible();
    // A search is read by its best match, whatever the feed was read by.
    await expect(
      sort.getByRole('button', { pressed: true }),
    ).toHaveAccessibleName(t('home.sort.match'));

    // Clearing leaves nothing behind, not even an empty `q=` — and the feed is
    // found again in the order it was left in, with the field ready for another.
    await clear.click();
    await expect(page).not.toHaveURL(/[?&]q=/);
    await expect(search).toBeFocused();
    await expect(
      sort.getByRole('button', { pressed: true }),
    ).toHaveAccessibleName(t('home.sort.likes'));
    await expect(page.getByRole('article').first()).toBeVisible();
  });

  test('is one step of history, however much was typed', async ({ page }) => {
    await page.goto('/');
    const search = visibleSearch(page);

    await search.fill('sword');
    await expect(page).toHaveURL(/[?&]q=sword/);
    await search.fill('cafe');
    // Enter does not wait for the pause.
    await search.press('Enter');
    await expect(page).toHaveURL(/[?&]q=cafe/);

    // Back to the feed and not to the previous word, the field following.
    await page.goBack();
    await expect(page).not.toHaveURL(/[?&]q=/);
    await expect(search).toHaveValue('');
  });

  test('offers a way on from a search that finds nothing', async ({ page }) => {
    await page.goto('/?q=zzzz');
    await expect(
      page.getByText(t('home.searchEmpty', { query: 'zzzz' })),
    ).toBeVisible();

    const idea = t('home.searchIdea.monster');
    await page.getByRole('button', { name: idea, exact: true }).click();

    await expect(page).toHaveURL(new RegExp(`[?&]q=${idea}`));
    await expect(visibleSearch(page)).toHaveValue(idea);
  });

  test('opens the folded sidebar onto the field', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('button', { name: t('home.filtersCollapse'), exact: true })
      .click();
    await expect(visibleSearch(page)).toHaveCount(0);

    await page
      .getByRole('button', { name: t('home.searchOpen'), exact: true })
      .click();

    await expect(visibleSearch(page)).toBeFocused();
  });

  test('keeps the search above the wall on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/');

    await visibleSearch(page).fill('cafe');

    await expect(page).toHaveURL(/[?&]q=cafe/);
    await expect(
      page.getByRole('article').getByRole('heading', { name: 'Café' }),
    ).toBeVisible();
  });
});

/**
 * The search field on screen. The page holds two, the sidebar's and the one
 * above the grid, and a width shows one of them.
 */
const visibleSearch = (page: Page) =>
  page
    .getByRole('searchbox', { name: t('home.searchLabel'), exact: true })
    .filter({ visible: true });
