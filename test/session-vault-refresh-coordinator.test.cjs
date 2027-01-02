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

describe('OPT-14 Session Vault cross-tab refresh coordinator', () => {
  it('allows one tab to own a provider lease and denies the competing tab', () => {
    const storage = createMemoryStorage();
    const first = library.createSessionVaultRefreshCoordinator(storage, { ownerId: 'tab-a', nowFn: () => 1000, leaseMs: 1000 });
    const second = library.createSessionVaultRefreshCoordinator(storage, { ownerId: 'tab-b', nowFn: () => 1000, leaseMs: 1000 });

    assert.equal(first.tryAcquire('google').acquired, true);
    const denied = second.tryAcquire('google');
    assert.equal(denied.acquired, false);
    assert.equal(denied.reason, 'held_by_other_tab');
    assert.equal(second.isHeldByOther('google'), true);
    assert.equal(first.release('google'), true);
    assert.equal(second.tryAcquire('google').acquired, true);
  });

  it('reclaims an expired lease and refuses unsupported providers', () => {
    const storage = createMemoryStorage();
    const first = library.createSessionVaultRefreshCoordinator(storage, { ownerId: 'tab-a', nowFn: () => 1000, leaseMs: 500 });
    const second = library.createSessionVaultRefreshCoordinator(storage, { ownerId: 'tab-b', nowFn: () => 1600, leaseMs: 500 });
    assert.equal(first.tryAcquire('microsoft').acquired, true);
    assert.equal(second.tryAcquire('microsoft').acquired, true);
    assert.equal(second.tryAcquire('unknown').reason, 'unsupported_provider');
  });

  it('recognizes the exact storage event key and exposes bounded telemetry', () => {
    const storage = createMemoryStorage();
    const coordinator = library.createSessionVaultRefreshCoordinator(storage, { ownerId: 'tab-a', nowFn: () => 2000, leaseMs: 2500 });
    assert.equal(coordinator.handleStorageEvent({ key: coordinator.storageKey }), true);
    assert.equal(coordinator.handleStorageEvent({ key: 'nocturne-google-token' }), false);
    coordinator.tryAcquire('jellyfin');
    const stats = coordinator.getStats();
    assert.equal(stats.leaseMs, 2500);
    assert.equal(stats.acquireCount, 1);
    assert.equal(stats.deniedCount, 0);
  });

  it('wires the coordinator around both proactive OAuth refresh schedulers and storage listeners', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    assert.match(html, /createSessionVaultRefreshCoordinator\(/);
    assert.match(html, /runSessionVaultRefresh\('google'/);
    assert.match(html, /runSessionVaultRefresh\('microsoft'/);
    assert.match(html, /sessionVaultRefreshCoordinator\.release\(provider\)/);
    assert.match(html, /sessionVaultRefreshCoordinator\.handleStorageEvent\(event\)/);
  });
});

