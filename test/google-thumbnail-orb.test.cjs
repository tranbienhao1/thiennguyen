'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('Google Drive thumbnails never fall back to raw googleusercontent URLs in browser covers', () => {
  assert.match(app, /function isBrowserExternalCoverUrl\(cover\)/);
  assert.match(app, /if \(isBrowserExternalCoverUrl\(cover\)\) return null;/);
  assert.match(app, /if \(isBrowserEnv && isGoogleUserContent\) return null;/);
  assert.match(app, /if \(!resp\) \{[\s\S]*?return null;[\s\S]*?\}/);
  assert.match(app, /typeof parsed\[key\] === 'string'[\s\S]*?!isBrowserExternalCoverUrl\(parsed\[key\]\)/);
  assert.match(app, /(?:typeof isBrowserExternalCoverUrl === 'function' && )?isBrowserExternalCoverUrl\(entry\.cover\)\) entry\.cover = null;/);
});

test('all browser entry points contain the ORB thumbnail guard', () => {
  for (const file of ['404.html', 'android/app/src/main/assets/index.html']) {
    const content = fs.readFileSync(path.join(root, file), 'utf8');
    assert.match(content, /function isBrowserExternalCoverUrl\(cover\)/, file);
    assert.match(content, /if \(isBrowserEnv && isGoogleUserContent\) return null;/, file);
  }
});

