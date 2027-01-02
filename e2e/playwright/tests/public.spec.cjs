const { test, expect, assertBrowserClean, assertUsable } = require('./fixtures.cjs');

async function openSettings(page) {
  const trigger = page.locator('#settings-trigger:visible, #mobile-settings:visible').first();
  await assertUsable(trigger, 'settings trigger');
  await trigger.click();
  await assertUsable(page.locator('#settings-modal[open] #settings-panel'), 'settings panel');
  const advanced = page.locator('#settings-modal[open] details:has(#google-client-id)');
  if (await advanced.count() && !(await advanced.getAttribute('open'))) await advanced.locator('summary').click();
}

async function openMobileSidebarIfNeeded(page) {
  const toggle = page.locator('#sidebar-toggle:visible');
  if (await toggle.count() && (await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click();
    await assertUsable(page.locator('#sidebar'), 'mobile sidebar');
  }
}

test.describe('public web real-browser smoke', () => {
  test('loads the public app and navigates the core views without browser errors', async ({ page, evidence }) => {
    const response = await page.goto('./?e2e=public-load', { waitUntil: 'domcontentloaded' });
    expect(response?.status(), 'public HTTP status').toBe(200);
    await expect(page).toHaveTitle('Roon — Music Library');
    await assertUsable(page.locator('#content-col'), 'library content');
    await openMobileSidebarIfNeeded(page);
    assertBrowserClean(evidence, 'initial load');

    const navigation = [
      ['Home', /Home/],
      ['Genres', /Thể loại/],
      ['Live Radio', /Live Radio/],
      ['Listen Later', /Listen Later/],
      ['Tag', /Tag/],
      ['History', /History/],
      ['Album', /^◉\s*Album/],
      ['Artist', /Nghệ sĩ/],
      ['Songs', /Bài hát/],
      ['Compositions', /Compositions/],
      ['My Live Radio', /My Live Radio/],
      ['Folders', /Thư mục/],
      ['Favorites', /Yêu thích/]
    ];
    for (const [label, pattern] of navigation) {
      await openMobileSidebarIfNeeded(page);
      const button = page.getByRole('button', { name: pattern }).first();
      await assertUsable(button, `${label} navigation`);
      await button.click();
      await assertUsable(page.locator('#content-col'), `${label} view`);
      assertBrowserClean(evidence, `${label} navigation`);
    }
  });

  test('search accepts special characters, clears, and survives a real reload', async ({ page, evidence }) => {
    await page.goto('./?e2e=search', { waitUntil: 'domcontentloaded' });
    const search = page.locator('#search:visible, #search-mobile:visible').first();
    await assertUsable(search, 'library search');
    const query = '<jazz & vocal> "night"';
    await search.fill(query);
    await expect(search).toHaveValue(query);
    await page.waitForTimeout(300);
    assertBrowserClean(evidence, 'search input');
    await search.fill('');
    await expect(search).toHaveValue('');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await assertUsable(page.locator('#content-col'), 'library after reload');
    assertBrowserClean(evidence, 'search reload');
  });

  test('settings Client ID field and empty token validation use the real UI', async ({ page, evidence }) => {
    await page.goto('./?e2e=settings', { waitUntil: 'domcontentloaded' });
    await openSettings(page);
    const clientId = page.locator('#settings-modal[open] #google-client-id');
    await assertUsable(clientId, 'Google Client ID field');
    const syntheticClientId = 'e2e-placeholder.apps.googleusercontent.com';
    await clientId.fill(syntheticClientId);
    await clientId.blur();
    await expect(clientId).toHaveValue(syntheticClientId);
    const tokenField = page.locator('#settings-modal[open] #google-token-direct');
    await tokenField.fill('');
    await page.locator('#settings-modal[open] #google-token-connect').click();
    await expect(page.locator('#settings-modal[open] #settings-error')).toBeVisible();
    await expect(page.locator('#settings-modal[open] #settings-error')).toContainText(/token|Access Token|nhập/i);
    assertBrowserClean(evidence, 'settings and empty token');
  });

  test('double-clicking settings does not create duplicate visible panels', async ({ page, evidence }) => {
    await page.goto('./?e2e=double-click', { waitUntil: 'domcontentloaded' });
    const settings = page.locator('#settings-trigger:visible, #mobile-settings:visible').first();
    await assertUsable(settings, 'settings trigger');
    await settings.dblclick();
    await expect(page.locator('#settings-modal #settings-panel')).toHaveCount(1);
    await expect(page.locator('#settings-modal')).toHaveCount(1);
    assertBrowserClean(evidence, 'double-click settings');
  });

  test('Google Drive OAuth is evidence-gated and fails red when the public client is invalid', async ({ page, context, evidence }) => {
    await page.goto('./?e2e=google-oauth', { waitUntil: 'domcontentloaded' });
    await openMobileSidebarIfNeeded(page);
    const connect = page.locator('#google-quick-connect:visible');
    await assertUsable(connect, 'Google quick connect');
    const popupPromise = context.waitForEvent('page', { timeout: 10_000 });
    await connect.click();
    const popup = await popupPromise;
    await popup.waitForLoadState('domcontentloaded');
    const popupText = await popup.locator('body').innerText();
    expect(popup.url()).toContain('accounts.google.com');
    if (/invalid_client|OAuth client was not found/i.test(popupText)) {
      throw new Error(`Google OAuth returned invalid_client. URL=${popup.url()}\n${popupText.slice(0, 500)}`);
    }
    await expect(popup.locator('body')).toContainText(/Google|Sign in|Đăng nhập/i);
    assertBrowserClean(evidence, 'Google OAuth popup');
  });

  test('offline reload keeps the app shell usable without mocking internal APIs', async ({ page, context, evidence }) => {
    await page.goto('./?e2e=offline', { waitUntil: 'domcontentloaded' });
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.locator('#content-col')).toBeVisible();
    await expect(page.locator('body')).not.toContainText('Unexpected identifier');
    expect(await page.evaluate(() => navigator.onLine)).toBe(false);
    expect(evidence.pageErrors, 'offline pageerror').toEqual([]);
  });
});

