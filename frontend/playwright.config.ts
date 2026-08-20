import { defineConfig, devices } from '@playwright/test';

/**
 * El e2e corre contra el sistema completo ya levantado:
 * docker compose + API (8000) + worker + frontend (3100).
 * Se documenta asi en el README para que sea reproducible.
 */
export default defineConfig({
  testDir: './e2e',
  // Comprueba que API, worker y frontend esten arriba antes de correr la suite.
  globalSetup: './e2e/global-setup.ts',
  timeout: 90000,
  expect: { timeout: 30000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3100',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
