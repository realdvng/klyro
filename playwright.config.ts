import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

const systemChrome = '/usr/bin/google-chrome';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  retries: 0,
  workers: 1,
  use: {
    headless: true,
    launchOptions:
      !process.env.CI && existsSync(systemChrome)
        ? { executablePath: systemChrome }
        : undefined,
  },
});
