const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const cdpURL = process.env.NOCTURNE_CDP_URL || 'http://127.0.0.1:9222';
const baseURL = process.env.NOCTURNE_PUBLIC_URL || 'https://tranbienhao1.github.io/thiennguyen/';
const statePath = path.resolve(process.env.NOCTURNE_STORAGE_STATE || path.join(__dirname, '.auth', 'drive.json'));
const timeoutMs = Number(process.env.NOCTURNE_AUTH_WAIT_MS || 180_000);

(async () => {
  const browser = await chromium.connectOverCDP(cdpURL);
  const context = browser.contexts()[0];
  if (!context) throw new Error('No Chrome browser context is exposed on the CDP port.');
  let page = context.pages().find(candidate => candidate.url().startsWith(baseURL));
  if (!page) page = await context.newPage();
  if (!page.url().startsWith(baseURL)) await page.goto(baseURL, { waitUntil: 'domcontentloaded' });

  const deadline = Date.now() + timeoutMs;
  console.log('Waiting for a real Google Drive token in the normal Chrome session. Complete login manually in Chrome.');
  while (Date.now() < deadline) {
    const observed = await page.evaluate(() => ({
      tokenPresent: Boolean(localStorage.getItem('nocturne-google-token')),
      accountPresent: Boolean(localStorage.getItem('nocturne-google-account')),
      config: localStorage.getItem('nocturne-google')
    }));
    if (observed.tokenPresent) {
      fs.mkdirSync(path.dirname(statePath), { recursive: true });
      const storageState = await context.storageState({ indexedDB: true });
      const localStorage = await page.evaluate(() => Object.keys(window.localStorage).map(name => ({
        name,
        value: window.localStorage.getItem(name) || ''
      })));
      const origin = new URL(page.url()).origin;
      const existingOrigin = storageState.origins.find(item => item.origin === origin);
      if (existingOrigin) existingOrigin.localStorage = localStorage;
      else storageState.origins.push({ origin, localStorage });
      fs.writeFileSync(statePath, JSON.stringify(storageState, null, 2));
      console.log(`Saved Playwright storage state to ${statePath}`);
      console.log(JSON.stringify(observed));
      process.exit(0);
    }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error('Timed out without observing nocturne-google-token in Chrome.');
})().catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});

