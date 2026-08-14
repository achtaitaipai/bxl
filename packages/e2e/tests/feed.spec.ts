import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';

// The labels come from the wording the app renders, so a copy change breaks
// these at the same commit it breaks the page — rather than a week later.
test.describe('the public feed', () => {
  test('renders the seeded sprites signed out', async ({ page }) => {
    await page.goto('/');

    // The toolbar under the header says what the grid is narrowed to, so the
    // page's own heading is there for the document rather than for the eye.
    await expect(
      page.getByRole('heading', { level: 1, name: t('home.title') }),
    ).toBeAttached();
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

    const group = page.getByRole('group', { name: t('home.sizeLabel') });
    // Four steps, and exactly one of them held down — which is what says the
    // control shows its own state rather than only setting it.
    const current = group.getByRole('button', { pressed: true });
    await expect(group.getByRole('button')).toHaveCount(4);
    await expect(current).toHaveAccessibleName(t('home.size.medium'));

    // The last step is « une sprite par ligne », and pressing it says so in the
    // address — a layout worth choosing is worth handing to someone else.
    await page.getByRole('button', { name: t('home.size.full') }).click();

    await expect(page).toHaveURL(/[?&]size=full/);
    await expect(current).toHaveAccessibleName(t('home.size.full'));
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
    await page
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

    // One control for the whole filter, pinned under the header: the grid is
    // paginated and unbounded, and a chip bar left on the first screen is a
    // filter nobody halfway down can reach.
    // Exact, like every `getByLabel` here: the page labels each sprite with its
    // own title, and a substring match would one day find one of those rather
    // than the control — as a strict-mode violation, far from the copy that
    // caused it.
    const filter = page.getByLabel(t('home.filterLabel'), { exact: true });
    await filter.selectOption({ label: t('sprite.category.tiles') });

    await expect(page).toHaveURL(/[?&]category=tiles/);
    // Chosen, and still chosen after the navigation it caused: the value is
    // read back from the URL rather than kept beside it.
    await expect(filter).toHaveValue('tiles');
    await expect(page.getByRole('article').first()).toBeVisible();
  });

  test('orders through the URL, and shuffles with a seed', async ({ page }) => {
    await page.goto('/');

    const sort = page.getByLabel(t('home.sortLabel'), { exact: true });
    // Anything but « les plus récents »: that one is the default, and the
    // address writes it by leaving it out — there would be nothing to assert.
    await sort.selectOption({ label: t('home.sort.likes') });

    await expect(page).toHaveURL(/[?&]sort=likes/);
    await expect(sort).toHaveValue('likes');
    await expect(page.getByRole('article').first()).toBeVisible();

    await sort.selectOption({ label: t('home.sort.random') });

    // The shuffle is in the address too — without it the second page of the
    // feed would be dealt from a different order than the first.
    await expect(page).toHaveURL(/[?&]sort=random/);
    await expect(page).toHaveURL(/[?&]seed=\d+/);
    await expect(page.getByRole('article').first()).toBeVisible();

    // …and a second shuffle is one click away, which re-picking the option the
    // select already holds could not do.
    const seed = new URL(page.url()).searchParams.get('seed');
    await page.getByLabel(t('home.reshuffle'), { exact: true }).click();

    await expect(page).not.toHaveURL(new RegExp(`[?&]seed=${seed}(&|$)`));
    await expect(page).toHaveURL(/[?&]seed=\d+/);
    await expect(page.getByRole('article').first()).toBeVisible();

    await sort.selectOption({ label: t('home.sort.color') });

    await expect(page).toHaveURL(/[?&]sort=color/);
    await expect(sort).toHaveValue('color');
    // The shuffle is left behind on the way out of « au hasard »: it means
    // nothing to the other sorts, and carrying it would split their cache in
    // two for a value none of them reads.
    await expect(page).not.toHaveURL(/[?&]seed=/);
    await expect(page.getByRole('article').first()).toBeVisible();
  });

  test('searches by title through the URL, accents aside', async ({ page }) => {
    await page.goto('/');

    // By role rather than by label, unlike the two selects above: the label
    // names the popup listbox as well as the input, so `getByLabel` finds both.
    const search = page.getByRole('combobox', {
      name: t('home.searchLabel'),
      exact: true,
    });
    // « Fantôme » is one of the seeded sprites — see `packages/seed`. The title
    // is data rather than wording, which is why it is written out here and not
    // read from `@repo/i18n` like every selector around it.
    await search.fill('fantome');

    // The field is a debounce behind the address on purpose, so this is also
    // what says the debounce lands.
    await expect(page).toHaveURL(/[?&]q=fantome/);
    // Typed without its circumflex and found anyway: the query and the column
    // it is compared against are folded the same way.
    await expect(
      page.getByRole('option').filter({ hasText: 'Fantôme' }),
    ).toBeVisible();
    await expect(
      page.getByRole('article').getByRole('heading', { name: 'Fantôme' }),
    ).toBeVisible();

    // Cleared through the button the reader actually has, and the filter leaves
    // nothing behind — not even an empty `q=`.
    await page.getByRole('button', { name: t('home.searchClear') }).click();

    await expect(search).toHaveValue('');
    await expect(page).not.toHaveURL(/[?&]q=/);
    await expect(page.getByRole('article').first()).toBeVisible();
  });
});
