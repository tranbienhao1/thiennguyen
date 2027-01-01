'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('Google Drive login uses the current low-friction browser flow', async (t) => {
  await t.test('GIS is preconnected and loaded before a user click', () => {
    assert.match(html, /preconnect" href="https:\/\/accounts\.google\.com"/);
    assert.match(html, /script data-gis="true" src="https:\/\/accounts\.google\.com\/gsi\/client"/);
    assert.match(html, /querySelector\('script\[data-gis="true"\]'\)/);
  });

  await t.test('The primary action explains the Google consent step without asking for a password', () => {
    assert.match(html, /id="google-connect-label"[^>]*>⚡ Đăng nhập 1-Chạm \(Khuyên dùng\)/);
    assert.match(html, /Mở cửa sổ Google, chọn tài khoản rồi bấm Cho phép/);
    assert.match(html, /NOCTURNE không nhận hoặc lưu mật khẩu của bạn/);
    assert.match(html, /id="google-account-summary-text"/);
  });

  await t.test('Account switching uses GIS select_account and displays the returned Drive account', () => {
    assert.match(html, /async function switchGoogleAccount\(\)/);
    assert.match(html, /connectGoogle\(clientId, 'select_account'\)/);
    assert.match(html, /requestGoogleToken\(\{clientId, prompt: authPrompt\}\)/);
    assert.match(html, /about\?fields=user\(permissionId,emailAddress,displayName\)/);
    assert.match(html, /localStorage\.setItem\(GOOGLE_ACCOUNT_PROFILE_KEY, JSON\.stringify\(profile\)\)/);
    assert.match(html, /id="google-switch-account"/);
  });

  await t.test('Login buttons expose a busy state and retain the readonly Drive scope', () => {
    assert.match(html, /function setGoogleLoginBusy\(isBusy\)/);
    assert.match(html, /button\.setAttribute\('aria-busy', isBusy \? 'true' : 'false'\)/);
    assert.match(html, /scope: 'https:\/\/www\.googleapis\.com\/auth\/drive\.readonly'/);
    assert.match(html, /function runGoogleLogin\(connect\)/);
  });
});

