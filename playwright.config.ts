import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  use: {
    baseURL: 'http://localhost:3099',
    headless: true,
  },
  webServer: {
    command: 'node dist/server/server/index.js',
    url: 'http://localhost:3099/api/health',
    reuseExistingServer: false,
    env: {
      PORT: '3099',
      BLACKSITE_DB_PATH: './data/e2e-test.sqlite',
    },
  },
});
