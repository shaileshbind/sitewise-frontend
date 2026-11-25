import { defineConfig, devices } from '@playwright/test'

/**
 * Browser tests for the admin dashboard. They run against a dashboard and backend that are already up (the worker
 * isn't needed), and sign in with an admin account taken from the environment, never from the repository:
 *
 *   E2E_ADMIN_EMAIL=… E2E_ADMIN_PASSWORD=… [E2E_BASE_URL=http://localhost:3001] npm run test:e2e
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3001',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
