import { expect, test } from '@playwright/test';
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

    // One button, four steps behind it: the line is a sentence, and a row of
    // four toggles beside it was three controls too many.
    const sizes = page.getByRole('button', {
      name: t('home.sizeLabel'),
      exact: true,
    });
    await sizes.click();

    const menu = page.getByRole('menu', { name: t('home.sizeLabel') });
    // Four steps, and exactly one of them ticked — which is what says the menu
    // holds a choice rather than a list of things to do.
    await expect(menu.getByRole('menuitemradio')).toHaveCount(4);
    await expect(
      menu.getByRole('menuitemradio', { checked: true }),
    ).toHaveAccessibleName(t('home.size.medium'));

    // The last step is « one sprite per row », and picking it says so in the
    // address — a layout worth choosing is worth handing to someone else.
    await menu
      .getByRole('menuitemradio', { name: t('home.size.full') })
      .click();

    await expect(page).toHaveURL(/[?&]size=full/);
    // Read back out of the menu rather than off the trigger, which wears the
    // step as an icon and has no name of its own to change. Put away again
    // before the page is measured: an open menu is over the grid.
    await sizes.click();
    await expect(
      menu.getByRole('menuitemradio', { checked: true }),
    ).toHaveAccessibleName(t('home.size.full'));
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();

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
    await sizes.click();
    await menu
      .getByRole('menuitemradio', { name: t('home.size.medium'), exact: true })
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

    // A segment of the line rather than a select: it prints the category in
    // force, and opens the eight over the wall. Its name is « Category » and
    // then that value — the word it shows says what the category *is*, and the
    // one carried off screen says what it is *of*; neither on its own is a name.
    //
    // Anchored, and on the word plus its space: the page labels each sprite with
    // its own title, and a loose substring would one day find one of those
    // rather than the control — as a strict-mode violation, far from the copy
    // that caused it. Matching the value too would be exact, but then the
    // locator would have to be rebuilt every time the thing it points at moves.
    const filter = page.getByRole('button', {
      name: new RegExp(`^${t('home.filterLabel')} `),
    });
    await expect(filter).toHaveAccessibleName(
      `${t('home.filterLabel')} ${t('home.filterAllCategories')}`,
    );

    await filter.click();
    await page
      .getByRole('group', { name: t('home.filterLabel') })
      .getByRole('button', { name: t('sprite.category.tiles'), exact: true })
      .click();

    await expect(page).toHaveURL(/[?&]category=tiles/);
    // Chosen, and still chosen after the navigation it caused: the value is
    // read back from the URL rather than kept beside it. It is also what the
    // line now says, the segment being the sentence and the control at once.
    await expect(filter).toHaveAccessibleName(
      `${t('home.filterLabel')} ${t('sprite.category.tiles')}`,
    );
    await expect(page.getByRole('article').first()).toBeVisible();
  });

  test('orders through the URL, and shuffles with a seed', async ({ page }) => {
    await page.goto('/');

    // The last segment of the line, and a menu like the size: it prints the
    // ordering in force, behind the word that says what the ordering is of. Same
    // anchored name as the category above, and for the same two reasons.
    const sort = page.getByRole('button', {
      name: new RegExp(`^${t('home.sortLabel')} `),
    });
    // Opened and picked from in one gesture, four times over: the wording is
    // resolved at the call site, so this stays a locator helper rather than a
    // second place that knows the keys.
    const pick = async (ordering: string) => {
      await sort.click();
      await page.getByRole('menuitemradio', { name: ordering }).click();
    };

    // Anything but « recent »: that one is the default, and the
    // address writes it by leaving it out — there would be nothing to assert.
    await pick(t('home.sort.likes'));

    await expect(page).toHaveURL(/[?&]sort=likes/);
    await expect(sort).toHaveAccessibleName(
      `${t('home.sortLabel')} ${t('home.sort.likes')}`,
    );
    await expect(page.getByRole('article').first()).toBeVisible();

    await pick(t('home.sort.random'));

    // The shuffle is in the address too — without it the second page of the
    // feed would be dealt from a different order than the first.
    await expect(page).toHaveURL(/[?&]sort=random/);
    await expect(page).toHaveURL(/[?&]seed=\d+/);
    await expect(page.getByRole('article').first()).toBeVisible();

    // …and a second shuffle is at the foot of that same menu, where it appears
    // only under this sort: re-picking the ordering already in force fires
    // nothing, so redrawing needs an item of its own.
    const seed = new URL(page.url()).searchParams.get('seed');
    await sort.click();
    await page.getByRole('menuitem', { name: t('home.reshuffle') }).click();

    await expect(page).not.toHaveURL(new RegExp(`[?&]seed=${seed}(&|$)`));
    await expect(page).toHaveURL(/[?&]seed=\d+/);
    await expect(page.getByRole('article').first()).toBeVisible();

    await pick(t('home.sort.color'));

    await expect(page).toHaveURL(/[?&]sort=color/);
    await expect(sort).toHaveAccessibleName(
      `${t('home.sortLabel')} ${t('home.sort.color')}`,
    );
    // And the shuffle item goes with the sort that read it.
    await sort.click();
    await expect(
      page.getByRole('menuitem', { name: t('home.reshuffle') }),
    ).toBeHidden();
    await page.keyboard.press('Escape');
    // The shuffle is left behind on the way out of « at random »: it means
    // nothing to the other sorts, and carrying it would split their cache in
    // two for a value none of them reads.
    await expect(page).not.toHaveURL(/[?&]seed=/);
    await expect(page.getByRole('article').first()).toBeVisible();
  });

  test('searches by title through the URL, accents aside', async ({ page }) => {
    await page.goto('/');

    // The field is not standing beside the line: the search is asked for over
    // the page, and there is nothing to type into until it is.
    await page
      .getByRole('button', { name: t('home.searchOpen'), exact: true })
      .click();

    // By role rather than by label: the label names the popup listbox as well as
    // the input, so `getByLabel` would find both.
    const search = page.getByRole('combobox', {
      name: t('home.searchLabel'),
      exact: true,
    });
    // « Café » is one of the seeded sprites — see `packages/seed`. The title
    // is data rather than wording, which is why it is written out here and not
    // read from `@repo/i18n` like every selector around it.
    await search.fill('cafe');

    // Typed without its accent and found anyway: the query and the column
    // it is compared against are folded the same way. The suggestions are the
    // one thing a pause still buys, so this is also what says that debounce
    // lands — and that the popup opens inside the dialog, where the focus trap
    // can reach it.
    await expect(
      page.getByRole('option').filter({ hasText: 'Café' }),
    ).toBeVisible();

    // And the feed behind is untouched meanwhile: what is being typed is the
    // reader's until they validate it, so nothing has been written to the
    // address yet.
    await expect(page).not.toHaveURL(/[?&]q=/);

    await page
      .getByRole('button', { name: t('home.searchSubmit'), exact: true })
      .click();

    // Validating is what closes the dialog, writes the query and narrows the
    // wall — one gesture, one history entry.
    await expect(search).toBeHidden();
    await expect(page).toHaveURL(/[?&]q=cafe/);
    await expect(
      page.getByRole('article').getByRole('heading', { name: 'Café' }),
    ).toBeVisible();

    // The query comes back down into the line as a segment of its own, quoted,
    // which is what says the search is still on while nothing is being typed.
    // Named in full rather than by its prefix: the magnifier that opens the
    // dialog is worded from the same stem, so a prefix would match both.
    const term = page.getByRole('button', {
      name: `${t('home.searchLabel')} ${t('home.searchTerm', { query: 'cafe' })}`,
      exact: true,
    });
    await expect(term).toBeVisible();

    // And dropping it is the button beside that segment — a different gesture
    // from searching again, so a different control. The filter leaves nothing
    // behind, not even an empty `q=`.
    await page
      .getByRole('button', { name: t('home.searchClear'), exact: true })
      .click();

    await expect(term).toBeHidden();
    await expect(page).not.toHaveURL(/[?&]q=/);
    await expect(page.getByRole('article').first()).toBeVisible();
  });

  test('validates the search with the suggestion picked', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('button', { name: t('home.searchOpen'), exact: true })
      .click();
    const search = page.getByRole('combobox', {
      name: t('home.searchLabel'),
      exact: true,
    });
    await search.fill('cafe');

    // Picking is committing: no button to press after it, and the dialog is
    // gone with the click.
    await page.getByRole('option').filter({ hasText: 'Café' }).click();
    await expect(search).toBeHidden();

    // The title rather than the letters that led to it — read off the parsed
    // address, since the accent reaches the URL percent-encoded.
    await expect
      .poll(() => new URL(page.url()).searchParams.get('q'))
      .toBe('Café');
    await expect(
      page.getByRole('article').getByRole('heading', { name: 'Café' }),
    ).toBeVisible();
  });

  test('commits on Enter, and dismissing leaves the query alone', async ({
    page,
  }) => {
    await page.goto('/');

    const open = page.getByRole('button', {
      name: t('home.searchOpen'),
      exact: true,
    });
    const search = page.getByRole('combobox', {
      name: t('home.searchLabel'),
      exact: true,
    });

    await open.click();
    // Enter in the field is the same commitment as the button beside it. Typed
    // and validated inside the same quarter second, which the test above never
    // is: nothing is waiting on a debounce to reach the address any more.
    await search.fill('cafe');
    await search.press('Enter');
    await expect(search).toBeHidden();
    await expect(page).toHaveURL(/[?&]q=cafe/);
    await expect(
      page.getByRole('button', {
        name: `${t('home.searchLabel')} ${t('home.searchTerm', { query: 'cafe' })}`,
        exact: true,
      }),
    ).toBeVisible();

    // Reopening starts from the query in force rather than from an empty field.
    await open.click();
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('cafe');

    // Typed over and then dismissed: dismissing is not validating, so the
    // address keeps the query that was actually run.
    await search.fill('sword');
    await page
      .getByRole('button', { name: t('home.searchClose'), exact: true })
      .click();

    await expect(search).toBeHidden();
    await expect(page).toHaveURL(/[?&]q=cafe/);

    // Escape is the other way out, on a field with no popup under it — the
    // combobox takes the ones that have a list to close, and only those.
    await open.click();
    await expect(search).toBeFocused();
    await search.press('Escape');

    await expect(search).toBeHidden();
    // And the focus goes back onto what opened the dialog, rather than to the
    // top of the document.
    await expect(open).toBeFocused();
    await expect(page).toHaveURL(/[?&]q=cafe/);
  });
});
