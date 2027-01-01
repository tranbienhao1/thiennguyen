'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const library = require('../library-utils.js');

class FakeBroadcastChannel {
  static rooms = new Map();

  constructor(name) {
    this.name = String(name);
    this.onmessage = null;
    this.closed = false;
    if (!FakeBroadcastChannel.rooms.has(this.name)) FakeBroadcastChannel.rooms.set(this.name, new Set());
    FakeBroadcastChannel.rooms.get(this.name).add(this);
  }

  postMessage(data) {
    if (this.closed) throw new Error('closed');
    const peers = FakeBroadcastChannel.rooms.get(this.name) || new Set();
    peers.forEach(peer => {
      if (peer !== this && !peer.closed && typeof peer.onmessage === 'function') peer.onmessage({ data });
    });
  }

  close() {
    this.closed = true;
    const peers = FakeBroadcastChannel.rooms.get(this.name);
    if (peers) peers.delete(this);
  }
}

test('BUG-13 cross-tab channel propagates cache invalidation and ignores the sender', () => {
  FakeBroadcastChannel.rooms.clear();
  const a = library.createCrossTabCacheSync({ root: { BroadcastChannel: FakeBroadcastChannel }, sourceId: 'a' });
  const b = library.createCrossTabCacheSync({ root: { BroadcastChannel: FakeBroadcastChannel }, sourceId: 'b' });
  const receivedA = [];
  const receivedB = [];
  a.subscribe(message => receivedA.push(message));
  b.subscribe(message => receivedB.push(message));

  assert.equal(a.publish('album_covers_updated', { byteLength: 12 }), true);
  assert.equal(receivedA.length, 0, 'the publishing tab must not receive its own message');
  assert.equal(receivedB.length, 1);
  assert.equal(receivedB[0].kind, 'album_covers_updated');
  assert.equal(receivedB[0].payload.byteLength, 12);

  b.publish('first_slice_invalidated', { keys: ['google:1'] });
  assert.equal(receivedA.length, 1);
  assert.deepEqual(receivedA[0].payload.keys, ['google:1']);
  a.close();
  b.close();
});

test('BUG-13 storage fallback works when BroadcastChannel is unavailable and closes cleanly', () => {
  const listeners = new Set();
  const values = new Map();
  const storage = {
    setItem(key, value) {
      values.set(key, value);
      listeners.forEach(listener => listener({ key, newValue: value }));
    },
    addEventListener(type, listener) {
      if (type === 'storage') listeners.add(listener);
    },
    removeEventListener(type, listener) {
      if (type === 'storage') listeners.delete(listener);
    }
  };
  const root = { localStorage: storage };
  const a = library.createCrossTabCacheSync({ root, sourceId: 'storage-a' });
  const b = library.createCrossTabCacheSync({ root, sourceId: 'storage-b' });
  const received = [];
  b.subscribe(message => received.push(message));

  assert.equal(a.isSupported(), true);
  assert.equal(a.publish('lyrics_invalidated', { trackIds: ['local:1'] }), true);
  assert.equal(received.length, 1);
  assert.equal(received[0].kind, 'lyrics_invalidated');
  assert.deepEqual(received[0].payload.trackIds, ['local:1']);
  a.close();
  b.close();
  assert.equal(a.publish('ignored_after_close', {}), false);
});

test('BUG-13 rejects stale, wrong-schema, and self-origin messages', () => {
  FakeBroadcastChannel.rooms.clear();
  const sync = library.createCrossTabCacheSync({ root: { BroadcastChannel: FakeBroadcastChannel }, sourceId: 'self', maxAgeMs: 20 });
  const received = [];
  sync.subscribe(message => received.push(message));
  const channel = new FakeBroadcastChannel('nocturne-cache-sync-v1');
  const original = sync.getStats();
  assert.equal(original.ignoredCount, 0);
  channel.postMessage({ channelName: 'nocturne-cache-sync-v1', schemaVersion: 2, sourceId: 'other', kind: 'bad', timestamp: Date.now(), payload: {} });
  channel.postMessage({ channelName: 'nocturne-cache-sync-v1', schemaVersion: 1, sourceId: 'other', kind: 'stale', timestamp: Date.now() - 1000, payload: {} });
  channel.postMessage({ channelName: 'nocturne-cache-sync-v1', schemaVersion: 1, sourceId: 'self', kind: 'self', timestamp: Date.now(), payload: {} });
  assert.equal(received.length, 0);
  channel.close();
  sync.close();
});
