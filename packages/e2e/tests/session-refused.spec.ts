import { expect, test } from '@playwright/test';
import type { Page, Route } from '@playwright/test';
import { t } from '@repo/i18n';
import { ficheDialog } from '#studio';

/**
 * What a save says when the door does not open.
 *
 * The other half of `guest-intent.spec.ts`: there the studio's button opens a
 * session and the sprite is written, here the session is refused and nothing
 * is. Four refusals, worded from four different places and only one of them a
 * code path the happy case ever touches —
 *
 * - the session could not be *read*, which is not the same as there being none:
 *   `useEnsureSession` will not open a guest over a reader who may well be
 *   signed in already, since Better Auth would mint one and swap their cookie;
 * - the guest limiter refused, and its answer carries a delay — the only thing
 *   in any of this the reader can act on, so it has to survive the trip from
 *   `X-Retry-After` to the sentence under the form;
 * - Better Auth refused for any other reason, which it words in English or not
 *   at all, the fallback being the caller's;
 * - the request got no answer whatsoever, which is the one failure the client
 *   throws instead of returning — see `attemptAuth`.
 *
 * On `/sprites/new` rather than on a fiche, and for the budget: that screen
 * makes no request until a button is pressed, so each of these costs one page
 * and nothing else. A fiche would mean walking in through the feed to find one.
 * What is being exercised is `useEnsureSession`, which the two share.
 *
 * Every refusal is stubbed at the network, so this file opens no session and
 * spends nothing against the auth limiter — see the budget in the README.
 */

const ANONYMOUS = '**/api/auth/sign-in/anonymous';

// The suite's own origin, which a stubbed response has to allow like the server
// it stands in for: this is a cross-origin call — 4300 to 4400 — so a header the
// client reads has to be exposed, and the preflight has to pass at all.
const CORS = {
  'Access-Control-Allow-Origin': 'http://localhost:4300',
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Expose-Headers': 'X-Retry-After',
};

/**
 * Answers the sign-in and lets its preflight through.
 *
 * Playwright routes by URL and the OPTIONS lands on the same one, so a stub
 * that answers everything answers the preflight too — and the POST under test
 * then never happens at all, which is a different failure wearing the same
 * message.
 */
const stub =
  (answer: (route: Route) => Promise<void>) =>
  (route: Route): Promise<void> =>
    route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 204, headers: CORS })
      : answer(route);

/**
 * Draws nothing, names it, and sets it aside.
 *
 * An untouched canvas is a sprite the server takes — `sprite_pixels_unique`
 * covers published drawings only — so what the press has to get past is the
 * session and nothing else. The title and the category are the two fields an
 * empty form leaves unanswered, and both are answered in the dialog the press
 * opens: a refused title would stop the press in the form, before the session
 * this file is about is ever asked for.
 *
 * Typed rather than rolled: the die hands its title over as it lands, and a
 * press sent before that would be refused for the empty field all the same.
 */
const setAside = async (page: Page) => {
  await page.goto('/sprites/new');
  await page
    .getByRole('button', { name: t('newSprite.submitDraft'), exact: true })
    .click();

  const dialog = ficheDialog(page);
  await dialog.getByLabel(t('sprite.form.title')).fill('Set aside');
  await dialog
    .getByLabel(t('sprite.form.category'))
    .selectOption({ label: t('sprite.category.objects') });
  await dialog
    .getByRole('button', { name: t('newSprite.submitDraft'), exact: true })
    .click();
};

/** Nothing was written: the author is still on the artboard, drawing in hand. */
const stayedPut = async (page: Page) => {
  await expect(page).toHaveURL(/\/sprites\/new$/);
};

test('a session that cannot be read does not open a guest', async ({
  page,
}) => {
  const signIns: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/sign-in/')) signIns.push(request.url());
  });

  // Every read of the session fails, from the app's first one on — the route is
  // in place before the page is. `getSession` would answer `null` to this and
  // the press would open a guest, over a real account had there been one, which
  // is the whole reason the hook does not use it.
  await page.route('**/api/auth/get-session', (route) => route.abort());

  await setAside(page);

  await expect(page.getByText(t('auth.session.unreadable'))).toBeVisible();
  await stayedPut(page);
  expect(signIns).toEqual([]);
});

test('the guest limiter’s delay reaches the form', async ({ page }) => {
  await page.route(
    ANONYMOUS,
    stub((route) =>
      route.fulfill({
        status: 429,
        headers: { ...CORS, 'X-Retry-After': '43' },
        contentType: 'application/json',
        body: '{"message":"rate limited"}',
      }),
    ),
  );

  await setAside(page);

  // The number, not « something went wrong »: it comes off the response header,
  // through `authErrorMessage`, and out of `useEnsureSession` as the answer to
  // the call rather than as state — which is what keeps it this press's.
  await expect(
    page.getByText(t('auth.rateLimit.retryIn', { seconds: 43 })),
  ).toBeVisible();
  await stayedPut(page);
});

test('a refusal nobody worded is still worded', async ({ page }) => {
  const writes: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('sprite.create')) writes.push(request.url());
  });

  await page.route(
    ANONYMOUS,
    stub((route) =>
      route.fulfill({
        status: 500,
        headers: CORS,
        contentType: 'application/json',
        body: '{}',
      }),
    ),
  );

  await setAside(page);

  // `authErrorMessage` answers everything but a 429 with the empty string, the
  // caller owning the fallback so it stays screen-specific. The assertion is
  // that the fallback is reached: an empty reason reads as « there is a session
  // now » to the caller, and the sprite would leave for a 401.
  await expect(page.getByText(t('auth.signIn.guestFailed'))).toBeVisible();
  expect(writes).toEqual([]);
});

test('a sign-in that got no answer says so in our own words', async ({
  page,
}) => {
  // No response at all, which is the one failure Better Auth throws rather than
  // returns — a `TypeError` carrying the browser's wording. « Failed to fetch »
  // is Chrome's, « NetworkError when attempting to fetch resource » is Firefox's,
  // and neither is a sentence this app ever wrote. See `attemptAuth`.
  await page.route(ANONYMOUS, (route) => route.abort());

  await setAside(page);

  await expect(page.getByText(t('common.networkError'))).toBeVisible();
  await expect(page.getByText('Failed to fetch')).toHaveCount(0);
});
