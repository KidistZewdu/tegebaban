import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 55000,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4297',
    channel: process.env.CHROME_CHANNEL || 'chrome',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 9000,
  },
  webServer: {
    command: 'node --import tsx apps/api/index.ts',
    env: {
      PORT: '4297',
      HOST: '127.0.0.1',
      DB_PATH: ':memory:',
      OPENAI_ENABLED: 'false',
      COOKIE_SECURE: 'false',
    },
    url: 'http://127.0.0.1:4297/api/state',
    reuseExistingServer: false,
  },
})
