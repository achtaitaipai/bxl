import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { t } from '@repo/i18n';
import { OIDC_URL } from '#config';

/**
 * Signing in, as the specs say it.
 *
 * One button does everything now — signing in and opening an account are the
 * same gesture, and only Better Auth knows which of the two happened. So do
 * these helpers: `signIn` is for an identity that has been here before,
 * `openAccount` for one that has not, and the difference between them is
 * entirely in where the round trip lands.
 *
 * Every one of them goes through the real button, the real callback and the
 * real hooks. See `oidc-server.ts` for what stands in for Google, and why
 * forging a session cookie instead would skip exactly the code worth testing.
 */

export type Identity = {
  /**
   * The subject the provider swears to, and what makes two visits the same
   * person. Unique per account within a run: the database outlives the spec.
   */
  sub: string;
  /** Defaults to `<sub>@example.test`. The header names the menu after it. */
  email?: string;
  /**
   * The display name the provider offers — and which the app throws away, every
   * time. Worth passing when a spec means to assert that it did.
   */
  name?: string;
  /** Withhold consent, the way pressing « Cancel » on a real one would. */
  refuse?: boolean;
};

/** Who the provider will say the next sign-in is. */
export async function becomes(identity: Identity): Promise<void> {
  const body = new URLSearchParams({ sub: identity.sub });

  if (identity.email) body.set('email', identity.email);
  if (identity.name) body.set('name', identity.name);
  if (identity.refuse) body.set('refuse', 'true');

  const response = await fetch(`${OIDC_URL}/identity`, {
    method: 'POST',
    body,
  });

  if (!response.ok) {
    throw new Error(`The e2e provider refused an identity: ${response.status}`);
  }
}

/**
 * Signs in somebody who already has an account, from wherever they are.
 *
 * The page is not navigated first: a spec that reached `/sign-in` by clicking a
 * like is testing that route, and sending it there again would erase what it
 * came with.
 */
export async function signIn(page: Page, identity: Identity): Promise<void> {
  await becomes(identity);
  await page.getByRole('button', { name: t('auth.signIn.google') }).click();
  // The button leaves this origin, so waiting on anything of the app's would
  // race the redirect. The provider's own hop is not a page Playwright should
  // ever be looking at — three redirects later this is the app again.
  await expect(page).not.toHaveURL(/\/sign-in/);
}

/**
 * Opens an account and names it.
 *
 * Names it, rather than accepting the drawn one, for a reason worth stating: a
 * spec cannot predict `randomName()`, so it cannot know the address the account
 * is at. Renaming on `/welcome` is how it gets one it can assert on — and it
 * exercises the screen every new account sees, in the same pass.
 */
export async function openAccount(
  page: Page,
  identity: Identity,
  name: string,
): Promise<void> {
  await becomes(identity);
  await page.getByRole('button', { name: t('auth.signIn.google') }).click();

  await expect(page).toHaveURL(/\/welcome/);
  // Substring matching, which is `getByLabel`'s default: Ark appends a required
  // indicator to the label text.
  await page.getByLabel(t('auth.field.name')).fill(name);
  await page.getByRole('button', { name: t('welcome.submit') }).click();
}
