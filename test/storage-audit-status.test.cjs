'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const library = require('../library-utils.js');

test('formatIndexedDbAuditStatus reports connection, version, recovery and audio buffer metrics', () => {
  const result = library.formatIndexedDbAuditStatus({
    connectionState: 'open',
    version: 5,
    reconnectCount: 2,
    sliceCount: 3,
    sliceBytes: 2 * 1024 * 1024,
    catalogCount: 1351
  });
  assert.equal(result.connectionLabel, 'Đang kết nối');
  assert.equal(result.versionLabel, 'v5');
  assert.equal(result.recoveryLabel, '2 lần');
  assert.equal(result.bufferLabel, '3 lát · 2.0 MB');
  assert.match(result.summary, /tự phục hồi 2 lần/);
});

test('formatIndexedDbAuditStatus clamps malformed diagnostics and exposes safe labels', () => {
  const result = library.formatIndexedDbAuditStatus({
    connectionState: 'error',
    version: -4,
    reconnectCount: -9,
    sliceCount: 'bad',
    sliceBytes: NaN
  });
  assert.equal(result.connectionLabel, 'Lỗi kết nối');
  assert.equal(result.versionLabel, '—');
  assert.equal(result.recoveryLabel, '0 lần');
  assert.equal(result.bufferLabel, '0 lát · 0 B');
});

test('storage audit UI and IndexedDB lifecycle hooks are wired in every browser asset', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.resolve(__dirname, '..');
  for (const file of ['index.html', '404.html', 'android/app/src/main/assets/index.html']) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    assert.match(html, /id="storage-audit-status"/, file);
    assert.match(html, /formatIndexedDbAuditStatus/, file);
    assert.match(html, /indexedDbReconnectCount/, file);
    assert.match(html, /idb_reconnected/, file);
  }
});

