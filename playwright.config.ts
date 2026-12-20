import { defineConfig, devices } from '@playwright/test';

const port = 4179;
const origin = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: 'e2e',
  timeout: 100_000,
  workers: 2,
  use: { baseURL: origin, trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run build && npm start',
    env: { HOST: '127.0.0.1', PORT: String(port) },
    url: `${origin}/health`,
    reuseExistingServer: false,
    timeout: 45_000,
  },
  projects: [
    { name: 'android-chromium', testMatch: 'table.spec.ts', use: { ...devices['Pixel 7'] } },
    { name: 'iphone-webkit', testMatch: 'table.spec.ts', use: { ...devices['iPhone 13'] } },
    { name: 'room-server', testMatch: 'rooms.spec.ts' },
  ],
});
