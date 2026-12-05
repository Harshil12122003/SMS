import { defineConfig, devices } from '@playwright/test';

const PORT = process.env.E2E_PORT ?? '3100';
const BASE_URL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;
const STAGING_ENABLED = process.env.E2E_STAGING_ENABLED === 'true';

const webServers = STAGING_ENABLED
  ? [
      {
        command: 'node dist/server.js',
        cwd: '../api',
        url: 'http://localhost:4000/api/v1/health',
        reuseExistingServer: false,
        timeout: 60_000,
        env: {
          ...process.env,
          PORT: '4000',
          CORS_ORIGIN: BASE_URL,
        },
      },
      {
        command: `npx next start -p ${PORT}`,
        url: BASE_URL,
        reuseExistingServer: false,
        timeout: 60_000,
      },
    ]
  : [
      {
        command: `npx next start -p ${PORT}`,
        url: BASE_URL,
        reuseExistingServer: false,
        timeout: 60_000,
      },
    ];

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: webServers,
});
