'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const library = require('../library-utils.js');

function createMemoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  const reads = new Map();
  return {
    getItem(key) {
      reads.set(key, (reads.get(key) || 0) + 1);
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) { values.set(key, String(value)); },
    getReads(key) { return reads.get(key) || 0; }
  };
}

describe('OPT-13 shortcut preference cache', () => {
  it('loads a signed keymap and MediaSession step once, then reuses the frozen snapshot', () => {
    const bundle = library.exportCustomKeymapBundle(
      { togglePlayPause: 'Space', seekForwardFine: 'r' },
      { seekStepFineSec: 3, seekStepCoarseSec: 25, exportedAt: '2027-01-02T00:00:00.000Z' }
    );
    const storage = createMemoryStorage({
      'nocturne-custom-keymap-v1': JSON.stringify(bundle),
      'nocturne-media-session-seek-steps-v1': JSON.stringify({ seekStepCoarseSec: 25 })
    });
    const cache = library.createShortcutPreferenceCache(storage);

    const first = cache.get();
    const second = cache.get();
    assert.strictEqual(first, second);
    assert.equal(first.customKeymap.bindings.seekForwardFine, 'r');
    assert.equal(first.seekSteps.seekStepFineSec, 3);
    assert.equal(first.seekSteps.seekStepCoarseSec, 25);
    assert.equal(first.mediaSessionSeekStepSec, 25);
    assert.equal(storage.getReads('nocturne-custom-keymap-v1'), 1);
    assert.equal(storage.getReads('nocturne-media-session-seek-steps-v1'), 1);
    assert.deepEqual(cache.getStats(), { cached: true, jsonParseCount: 2 });
  });

  it('clamps malformed or plain numeric MediaSession storage without throwing', () => {
    const storage = createMemoryStorage({
      'nocturne-custom-keymap-v1': '{broken',
      'nocturne-media-session-seek-steps-v1': '999'
    });
    const cache = library.createShortcutPreferenceCache(storage);
    const snapshot = cache.get();
    assert.equal(snapshot.seekSteps.seekStepFineSec, 30);
    assert.equal(snapshot.seekSteps.seekStepCoarseSec, 120);
    assert.equal(snapshot.loadedFromStorage, true);
  });

  it('invalidates only on an explicit storage change and rebuilds descriptors', () => {
    const storage = createMemoryStorage({
      'nocturne-media-session-seek-steps-v1': JSON.stringify({ seekStepCoarseSec: 12 })
    });
    const cache = library.createShortcutPreferenceCache(storage);
    const first = cache.get();
    storage.setItem('nocturne-media-session-seek-steps-v1', JSON.stringify({ seekStepCoarseSec: 30 }));
    assert.equal(cache.get().mediaSessionSeekStepSec, 12);
    cache.invalidate();
    const refreshed = cache.get();
    assert.notStrictEqual(refreshed, first);
    assert.equal(refreshed.mediaSessionSeekStepSec, 30);
  });

  it('wires the cache into Listening Room keyboard and MediaSession handlers', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    assert.match(html, /createShortcutPreferenceCache\(/);
    assert.match(html, /state\.shortcutPreferences = shortcutPreferenceCache \? shortcutPreferenceCache\.get\(\) : null/);
    assert.match(html, /customKeymap: shortcutPreferences\.customKeymap, seekSteps: shortcutPreferences\.seekSteps/);
    assert.match(html, /state\.shortcutPreferences\.mediaSessionSeekStepSec/);
    assert.match(html, /nocturne-media-session-seek-steps-v1/);
  });
});

