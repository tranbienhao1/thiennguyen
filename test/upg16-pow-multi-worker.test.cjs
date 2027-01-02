const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const library = require('../library-utils.js');

function createVmWorkerEnv() {
  const blobStore = new Map();
  const revokedUrls = [];
  const createdWorkers = [];
  let urlSeq = 0;

  class MockBlob {
    constructor(parts) {
      this.source = parts.map(part => String(part)).join('');
    }
  }

  const MockURL = {
    createObjectURL(blob) {
      const url = `blob:pow-${++urlSeq}`;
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

  return { MockWorker, MockBlob, MockURL, revokedUrls, createdWorkers };
}

test('UPG-16 partitions LRCLIB PoW into disjoint stride workers and returns the first valid solution', async () => {
  const env = createVmWorkerEnv();
  const runner = library.createLrclibPowWorkerRunner({
    Worker: env.MockWorker,
    Blob: env.MockBlob,
    URL: env.MockURL,
    workerCount: 3
  });
  const prefix = 'upg16-parallel-';
  const targetHex = '00ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff';
  const solved = await runner.solve(prefix, targetHex, { batchSize: 8, maxIterations: 200000 });
  const sync = library.solveLrclibChallengeSync(prefix, targetHex, { maxIterations: 200000 });

  assert.equal(env.createdWorkers.length, 3);
  assert.equal(env.revokedUrls.length, 3);
  assert.equal(solved.usedWorker, true);
  assert.equal(solved.mode, 'worker-parallel');
  assert.equal(solved.parallel, true);
  assert.equal(solved.workerCount, 3);
  assert.equal(solved.nonce, sync.nonce);
  assert.equal(solved.publishToken, sync.publishToken);
  assert.equal(solved.hashHex, sync.hashHex);

  const solveMessages = env.createdWorkers.map(worker => worker.posts.find(message => message.type === 'solve'));
  assert.deepEqual(solveMessages.map(message => message.startNonce), [0, 1, 2]);
  assert.ok(solveMessages.every(message => message.stride === 3));
  assert.equal(solveMessages.reduce((sum, message) => sum + message.maxIterations, 0), 200000);
  assert.equal(runner.getTelemetry().parallelRuns, 1);
  assert.equal(runner.getActiveWorkerCount(), 0);
  assert.ok(env.createdWorkers.every(worker => worker.terminated), 'all losing workers must be terminated after a winner returns');
});

test('UPG-16 aggregates progress against the global maxIterations and aborts every stride worker', async () => {
  const env = createVmWorkerEnv();
  const runner = library.createLrclibPowWorkerRunner({
    Worker: env.MockWorker,
    Blob: env.MockBlob,
    URL: env.MockURL,
    workerCount: 3
  });
  const abortController = new AbortController();
  const snapshots = [];
  await assert.rejects(
    () => runner.solve('upg16-abort-', '0000000000000000000000000000000000000000000000000000000000000000', {
      batchSize: 4,
      maxIterations: 900000,
      signal: abortController.signal,
      onProgress(snapshot) {
        snapshots.push(snapshot);
        if (snapshots.length === 1) abortController.abort('cancelled_parallel');
      }
    }),
    error => error && error.name === 'AbortError'
  );
  assert.ok(snapshots.length >= 1);
  assert.ok(snapshots.some(snapshot => snapshot.mode === 'worker-parallel'));
  assert.ok(snapshots.every(snapshot => snapshot.maxIterations === 900000));
  assert.equal(runner.getActiveWorkerCount(), 0);
  assert.ok(env.createdWorkers.every(worker => worker.terminated));
});
