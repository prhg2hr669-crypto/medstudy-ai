import { defineConfig, devices } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * End-to-end tests: a real browser drives the real app on a fresh embedded
 * database (e2e/serve.mjs wipes it before starting). With a production build
 * (`pnpm build`) the server is `next start`, otherwise `next dev`.
 */
const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE_URL = `http://localhost:${PORT}`;
const DATA_DIR = process.env.E2E_DATA_DIR ?? join(tmpdir(), 'medstudy-e2e-db');
// One file per port, so that two runs can go side by side (E2E_PORT and E2E_DATA_DIR).
export const STUDENT_STATE = `e2e/.auth/student-${PORT}.json`;

export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  expect: { timeout: 20_000, toHaveScreenshot: { stylePath: './e2e/heart-reference.css', maxDiffPixels: 100 } },
  snapshotPathTemplate: '{testDir}/reference/{arg}{ext}',
  // One server, one database: tests that write (quiz, cases) run one after another.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL,
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/, use: { ...devices['Desktop Chrome'] } },
    { name: 'public', testMatch: /public\.spec\.ts/, use: { ...devices['Desktop Chrome'] } },
    {
      name: 'desktop',
      testMatch: /(study|environments|review|ocr|ecg|echo|af-case|cell-lab|vr-lab)\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, storageState: STUDENT_STATE },
    },
    {
      name: 'phone',
      testMatch: /phone\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...devices['Pixel 7'], storageState: STUDENT_STATE },
    },
    {
      // One column, so the heart has the full width and nothing of it is out of frame.
      name: 'reference',
      testMatch: /heart-reference\.spec\.ts/,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 760, height: 900 },
        storageState: STUDENT_STATE,
        contextOptions: { reducedMotion: 'reduce' },
      },
    },
  ],
  webServer: {
    command: 'node e2e/serve.mjs',
    url: `${BASE_URL}/api/v1/health`,
    reuseExistingServer: false,
    timeout: 240_000,
    stdout: 'ignore',
    stderr: 'pipe',
    env: {
      E2E_PORT: String(PORT),
      MEDSTUDY_DATA_DIR: DATA_DIR,
      // Plain http on localhost: the session cookie cannot be Secure here.
      MEDSTUDY_INSECURE_COOKIES: '1',
      // The review test takes the administrator's role with this code (e2e/review.spec.ts).
      MEDSTUDY_ADMIN_CODE: 'codice-delle-prove-nel-browser',
      NEXT_TELEMETRY_DISABLED: '1',
    },
  },
});
