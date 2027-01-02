const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const library = require('../library-utils.js');

function createVmWorkerEnv() {
  const blobStore = new Map();
  const createdWorkers = [];
  const revokedUrls = [];
  let urlSeq = 0;

  class MockBlob {
    constructor(parts) {
      this.source = parts.map(part => String(part)).join('');
    }
  }

  const MockURL = {
    createObjectURL(blob) {
      const url = `blob:opt16-${++urlSeq}`;
      blobStore.set(url, blob.source);
      return url;
    },
    revokeObjectURL(url) {
      revokedUrls.push(url);
      blobStore.delete(url);
    }
  };

  class MockWorker {
    constructor(url) {
      const source = blobStore.get(url);
      assert.ok(source, 'worker source must exist before immediate URL revocation');
      this.terminated = false;
      this.posts = [];
      this.listeners = { message: [], error: [] };
      const selfGlobal = {
        onmessage: null,
        Uint8Array, Uint32Array, DataView, ArrayBuffer, Math, Date, Number, String, Boolean, Array, Error,
        setTimeout: (fn, ms) => setTimeout(() => { if (!this.terminated) fn(); }, ms),
        clearTimeout,
        postMessage: data => {
          if (this.terminated) return;
          setImmediate(() => {
            if (this.terminated) return;
            const event = { data };
            if (typeof this.onmessage === 'function') this.onmessage(event);
            this.listeners.message.forEach(listener => listener(event));
          });
        }
      };
      selfGlobal.self = selfGlobal;
      this.selfGlobal = selfGlobal;
      this.onmessage = null;
      this.onerror = null;
      vm.runInNewContext(source, selfGlobal);
      createdWorkers.push(this);
    }

    addEventListener(type, listener) {
      if (this.listeners[type]) this.listeners[type].push(listener);
    }

    removeEventListener(type, listener) {
      if (!this.listeners[type]) return;
      this.listeners[type] = this.listeners[type].filter(item => item !== listener);
    }

    postMessage(data) {
      this.posts.push(data);
      setImmediate(() => {
        if (!this.terminated && typeof this.selfGlobal.onmessage === 'function') {
          this.selfGlobal.onmessage({ data });
        }
      });
    }

    terminate() {
      this.terminated = true;
      if (typeof this.selfGlobal.onmessage === 'function') {
        try { this.selfGlobal.onmessage({ data: { type: 'abort' } }); } catch (_) {}
      }
    }
  }

  return { MockWorker, MockBlob, MockURL, createdWorkers, revokedUrls };
}

test('OPT-16 reuses one short-lived warm Worker for sequential lyric PoW contributions', async () => {
  const env = createVmWorkerEnv();
  const runner = library.createLrclibPowWorkerRunner({
    Worker: env.MockWorker,
    Blob: env.MockBlob,
    URL: env.MockURL,
    warmPool: true,
    warmPoolIdleMs: 40
  });
  const targetHex = 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff';

  const first = await runner.solve('opt16-first-', targetHex, { maxIterations: 10 });
  const second = await runner.solve('opt16-second-', targetHex, { maxIterations: 10 });

  assert.equal(first.usedWorker, true);
  assert.equal(second.usedWorker, true);
  assert.equal(env.createdWorkers.length, 1, 'sequential solves must reuse the warm Worker');
  assert.equal(env.revokedUrls.length, 1, 'the pooled worker Blob URL is revoked once at creation');
  assert.equal(runner.getActiveWorkerCount(), 0);
  const telemetry = runner.getTelemetry();
  assert.equal(telemetry.warmPoolCreates, 1);
  assert.equal(telemetry.warmPoolHits, 1);
  assert.equal(telemetry.warmPoolReleases, 2);
  assert.equal(env.createdWorkers[0].terminated, false, 'worker remains alive during the short idle window');

  await new Promise(resolve => setTimeout(resolve, 70));
  assert.equal(env.createdWorkers[0].terminated, true, 'idle worker must be evicted');
  assert.equal(runner.getTelemetry().warmPoolEvictions, 1);
  runner.dispose('opt16_test_cleanup');
});

test('OPT-16 abort and dispose terminate a busy warm Worker without leaving it reusable', async () => {
  const env = createVmWorkerEnv();
  const runner = library.createLrclibPowWorkerRunner({
    Worker: env.MockWorker,
    Blob: env.MockBlob,
    URL: env.MockURL,
    warmPool: true,
    warmPoolIdleMs: 1000
  });
  const abortController = new AbortController();
  const pending = runner.solve('opt16-abort-', '0000000000000000000000000000000000000000000000000000000000000000', {
    maxIterations: 500000,
    batchSize: 8,
    signal: abortController.signal
  });
  abortController.abort('opt16_cancel');
  await assert.rejects(pending, error => error && error.name === 'AbortError');
  assert.equal(runner.getActiveWorkerCount(), 0);
  assert.equal(env.createdWorkers.length, 1);
  assert.equal(env.createdWorkers[0].terminated, true);
  runner.dispose('opt16_test_cleanup');
});

