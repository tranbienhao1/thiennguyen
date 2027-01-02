const path = require('node:path');
const { defineConfig, devices } = require('@playwright/test');

const chromePath = process.env.NOCTURNE_CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

module.exports = defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: path.join('test-results', 'results.json') }]],
  use: {
    baseURL: process.env.NOCTURNE_PUBLIC_URL || 'https://tranbienhao1.github.io/thiennguyen/',
    storageState: process.env.NOCTURNE_STORAGE_STATE || undefined,
    browserName: 'chromium',
    headless: process.env.NOCTURNE_HEADFUL !== '1',
    launchOptions: { executablePath: chromePath },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure'
  },
  projects: [
    { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 } } },
    { name: 'mobile-chrome', use: { ...devices['Pixel 5'], viewport: { width: 390, height: 844 }, isMobile: true } }
  ]
});

