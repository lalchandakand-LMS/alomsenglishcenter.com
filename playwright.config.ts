import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173';
const sqlitePath = `/tmp/aec-live-chat-e2e-${process.pid}.sqlite`;

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: 'live-chat.spec.ts',
  outputDir: '/tmp/aec-playwright-live-chat-results',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL,
    browserName: 'chromium',
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    viewport: { width: 1440, height: 1000 },
  },
  webServer: {
    command: `rm -f "${sqlitePath}" "${sqlitePath}-shm" "${sqlitePath}-wal" && npm run start`,
    url: `${baseURL}/api/installer/status`,
    timeout: 60_000,
    reuseExistingServer: false,
    stdout: 'pipe',
    stderr: 'pipe',
    env: {
      NODE_ENV: 'production',
      DB_CLIENT: 'sqlite',
      SQLITE_PATH: sqlitePath,
      SESSION_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      UPDATE_SIGNING_SECRET: 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
      STUDY_COACH_EXTERNAL_URL: '',
      STUDY_COACH_API_KEY: '',
      PORT: '4173',
    },
  },
});
