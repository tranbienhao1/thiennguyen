'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const library = require('../library-utils.js');

function createMemoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
}

describe('UPG-14 Session Vault diagnostics', () => {
  it('formats permanent, active and expired session windows without inventing a date', () => {
    const now = Date.UTC(2027, 0, 2, 10, 0, 0);
    assert.equal(library.formatSessionVaultExpiry(null, now), 'Không đặt hạn');
    assert.equal(library.formatSessionVaultExpiry(now + (90 * 60 * 1000), now), 'Còn 1 giờ 30 phút');
    assert.equal(library.formatSessionVaultExpiry(now - 1, now), 'Đã hết hạn');
  });

  it('returns one deterministic row for every supported provider and exposes cold-start action', () => {
    const now = Date.UTC(2027, 0, 2, 10, 0, 0);
    const vault = library.createMultiProviderSessionVault(createMemoryStorage(), { nowFn: () => now });
    vault.recordSession('google', { accessTokenPresent: true, expiresAt: now + 60 * 60 * 1000, accountHint: 'qa@example.com' });
    vault.recordSession('microsoft', { accessTokenPresent: true, expiresAt: now + 60 * 1000, refreshCapable: true });
    vault.recordSession('subsonic', { accessTokenPresent: true, accountHint: 'navidrome', lastStatus: 'connected' });
    vault.recordSession('jellyfin', { accessTokenPresent: true, accountHint: 'user-1', lastStatus: 'connected' });
    vault.recordSession('blackcandy', { accessTokenPresent: true, accountHint: 'qa@example.com', lastStatus: 'connected' });

    const rows = library.buildSessionVaultDiagnostics(vault, now);
    assert.deepEqual(rows.map(row => row.provider), ['google', 'microsoft', 'subsonic', 'jellyfin', 'blackcandy']);
    assert.equal(rows[0].displayName, 'Google Drive');
    assert.equal(rows[0].action, 'reuse_cached_token');
    assert.equal(rows[0].accountHint, 'qa@example.com');
    assert.equal(rows[1].action, 'silent_refresh');
    assert.equal(rows[2].action, 'static_credentials_ready');
    assert.equal(rows.every(row => row.coldStart === true), true);
  });

  it('does not expose token material and maps unknown actions explicitly', () => {
    const vault = library.createMultiProviderSessionVault(createMemoryStorage());
    vault.recordSession('google', { accessToken: 'Bearer ya29.secret-token-value', accountHint: 'Bearer ya29.secret-token-value' });
    const rows = library.buildSessionVaultDiagnostics(vault, Date.now());
    assert.equal(rows[0].accountHint, '');
    assert.equal(library.formatSessionVaultColdStartAction('unexpected'), 'Chưa rõ trạng thái');
  });

  it('wires the diagnostics panel, refresh action and actual Session Vault into the settings page', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    assert.match(html, /id="session-vault-diagnostics-section"/);
    assert.match(html, /id="session-vault-diagnostics-rows"/);
    assert.match(html, /createMultiProviderSessionVault\(/);
    assert.match(html, /buildSessionVaultDiagnostics\(/);
    assert.match(html, /refresh-session-vault-btn/);
    assert.match(html, /state\.sessionVault = sessionVault/);
    assert.match(html, /window\.refreshSessionVaultDiagnostics/);
  });
});

