import { defineConfig, devices } from '@playwright/test';
import { API_URL, BASE_URL, OIDC_URL, stackEnv } from '#config';

export default defineConfig({
  testDir: './tests',
  // A smoke suite is a sequence, not a matrix: Better Auth rate limits sign-up
  // to five a minute for the whole process, and every spec shares one database.
  // One worker is what keeps both facts true.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['html'], ['list']] : [['list']],
  timeout: 30_000,
  expect: { timeout: 10_000 },
  globalSetup: './src/global-setup.ts',

  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // The app is English, and so is anything the browser formats for itself.
    locale: 'en-GB',
    timezoneId: 'Europe/Paris',
  },

  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],

  // `pnpm --filter` rather than the root `pnpm dev`: that one goes through
  // `turbo run dev`, whose TUI has no terminal to draw into here.
  webServer: [
    // First, because the server reads its address at boot and the browser is
    // sent to it mid-spec. It holds no state worth keeping between runs — the
    // identities are set by the specs themselves.
    {
      command: 'pnpm --filter @repo/e2e oidc',
      cwd: '../..',
      url: `${OIDC_URL}/health`,
      env: stackEnv,
      reuseExistingServer: false,
      timeout: 30_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command: 'pnpm --filter @repo/server dev',
      cwd: '../..',
      url: `${API_URL}/health`,
      env: stackEnv,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command: 'pnpm --filter @repo/web dev',
      cwd: '../..',
      url: BASE_URL,
      env: stackEnv,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
  ],
});
