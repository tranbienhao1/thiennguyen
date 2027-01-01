'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

describe('Web UX upgrade — install prompt, keyboard access and image hints', () => {
  it('provides a skip link and a labeled content region', () => {
    assert.match(html, /id="skip-to-content"[^>]+href="#content-col"/);
    assert.match(html, /id="content-col"[^>]+role="region"/);
    assert.match(html, /aria-label="Nội dung thư viện"/);
  });

  it('restores visible keyboard focus without changing the touch-first skin', () => {
    assert.match(html, /<style id="web-ux-upgrade">/);
    assert.match(html, /:focus-visible\s*\{[\s\S]*outline: 2px solid #92cce2/);
    assert.match(html, /\.skip-link:focus-visible\s*\{[\s\S]*transform: translateY\(0\)/);
  });

  it('exposes a browser PWA install action and handles install completion', () => {
    assert.match(html, /id="install-app-btn"/);
    assert.match(html, /beforeinstallprompt/);
    assert.match(html, /promptEvent\.prompt\(\)/);
    assert.match(html, /appinstalled/);
  });

  it('progressively adds lazy loading and async decoding to generated artwork', () => {
    assert.match(html, /function setupWebInstallAndImageHints|setupWebInstallAndImageHints/);
    assert.match(html, /setAttribute\('loading', 'lazy'\)/);
    assert.match(html, /setAttribute\('decoding', 'async'\)/);
    assert.match(html, /imageHintObserver\.observe\(document\.body/);
  });

  it('makes toast announcements available to assistive technology', () => {
    assert.match(html, /id="toast"[^>]+role="status"/);
    assert.match(html, /id="toast"[^>]+aria-live="polite"/);
    assert.match(html, /id="toast"[^>]+aria-atomic="true"/);
  });
});

