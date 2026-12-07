import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  workers: 3,
  reporter: 'list',
  use: { baseURL: 'http://localhost:5181', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, trace: 'off' },
  webServer: { command: 'node tools/serve.mjs 5181', url: 'http://localhost:5181', reuseExistingServer: true },
});
