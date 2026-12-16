'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const virtualScrollSrc = fs.readFileSync(path.join(ROOT, 'virtual-scroll.js'), 'utf8');

function createMockEventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      if (listeners.has(type)) listeners.get(type).delete(fn);
    },
    dispatchEvent(type, ev) {
      const set = listeners.get(type);
      if (!set) return;
      for (const fn of Array.from(set)) fn(ev || { type });
    },
    listenerCount(type) {
      return listeners.has(type) ? listeners.get(type).size : 0;
    }
  };
}

function loadVirtualScrollSandbox(winOverrides = {}) {
  const winET = createMockEventTarget();
  const colET = createMockEventTarget();
  const listET = createMockEventTarget();

  const contentCol = Object.assign(colET, {
    id: 'content-col',
    scrollTop: 0,
    clientHeight: 900,
    offsetHeight: 900,
    _overflowY: 'auto'
  });

  const container = Object.assign(listET, {
    id: 'track-list',
    hidden: false,
    offsetParent: contentCol,
    offsetTop: 120,
    innerHTML: '',
    classList: { contains: () => false },
    dataset: {},
    getBoundingClientRect() {
      return { top: 120 - (win.innerWidth < 1024 ? win.scrollY : contentCol.scrollTop) };
    },
    contains() { return true; },
    querySelectorAll(sel) {
      if (sel === '[data-track-id]') {
        const matches = (container.innerHTML.match(/data-track-id="([^"]+)"/g) || []);
        return matches.map(m => {
          const id = m.slice(15, -1);
          return { dataset: { trackId: id }, classList: { add() {}, remove() {} }, querySelector: () => null };
        });
      }
      return [];
    }
  });

  const win = Object.assign(winET, {
    innerWidth: 1280,
    innerHeight: 900,
    scrollY: 0,
    pageYOffset: 0,
    isNativeAndroid: false,
    NocturneNative: null,
    getComputedStyle(el) {
      return { overflowY: el === contentCol ? contentCol._overflowY : 'visible' };
    },
    scrollTo({ top }) {
      win.scrollY = top;
      win.pageYOffset = top;
    }
  }, winOverrides);

  const doc = {
    documentElement: { scrollTop: 0 },
    getElementById(id) {
      if (id === 'content-col') return contentCol;
      if (id === 'track-list') return container;
      return null;
    }
  };

  const sandbox = {
    window: win,
    document: doc,
    globalThis: null,
    requestAnimationFrame: (cb) => cb(),
    setTimeout,
    clearTimeout,
    console
  };
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  win.window = win;
  win.document = doc;

  vm.runInNewContext(virtualScrollSrc, sandbox);
  return { sandbox, win, winET, contentCol, colET, container, listET };
}

describe('Run #93 Challenger regressions (v3.9.106)', () => {
  it('VirtualTrackList.destroy() removes delegated click/contextmenu/keydown listeners so view switches do not multiply handlers', () => {
    const { sandbox, container, listET } = loadVirtualScrollSandbox();
    const tracks = Array.from({ length: 60 }, (_, i) => ({
      id: 'trk-' + i,
      title: 'Song ' + i,
      artist: 'Artist',
      album: 'Album'
    }));

    let ratingClicks = 0;
    let queueClicks = 0;
    let versionToggles = 0;
    let rowActivations = 0;

    // Simulate switching My Songs -> My Albums (destroy) -> My Songs twice
    const v1 = sandbox.renderVirtualizedTrackRows(container, tracks, {
      onRatingClick: () => { ratingClicks++; },
      onQueueAction: () => { queueClicks++; },
      onVersionToggle: () => { versionToggles++; },
      onRowClick: () => { rowActivations++; }
    });
    v1.destroy();

    const v2 = sandbox.renderVirtualizedTrackRows(container, tracks, {
      onRatingClick: () => { ratingClicks++; },
      onQueueAction: () => { queueClicks++; },
      onVersionToggle: () => { versionToggles++; },
      onRowClick: () => { rowActivations++; }
    });
    v2.destroy();

    const v3 = sandbox.renderVirtualizedTrackRows(container, tracks, {
      onRatingClick: () => { ratingClicks++; },
      onQueueAction: () => { queueClicks++; },
      onVersionToggle: () => { versionToggles++; },
      onRowClick: () => { rowActivations++; }
    });

    assert.equal(listET.listenerCount('click'), 1, 'exactly 1 delegated click listener must remain active after destroy + re-mount');
    assert.equal(listET.listenerCount('contextmenu'), 1, 'exactly 1 delegated contextmenu listener must remain active after destroy + re-mount');
    assert.equal(listET.listenerCount('keydown'), 1, 'exactly 1 delegated keydown listener must remain active after destroy + re-mount');

    const starBtn = { dataset: { ratingTrackId: 'trk-1' }, closest: (s) => s === '[data-rating-track-id]' ? starBtn : null };
    listET.dispatchEvent('click', { target: starBtn, stopPropagation() {} });
    assert.equal(ratingClicks, 1, 'single rating star click must fire onRatingClick exactly once');

    const queueBtn = { dataset: { queueAction: 'play_next', trackId: 'trk-1' }, closest: (s) => s === '[data-queue-action]' ? queueBtn : null };
    listET.dispatchEvent('click', { target: queueBtn, stopPropagation() {} });
    assert.equal(queueClicks, 1, 'single queue action click must fire onQueueAction exactly once');

    const verBtn = { dataset: { versionKey: 'k1' }, closest: (s) => s === '[data-version-action="toggle"]' ? verBtn : null };
    listET.dispatchEvent('click', { target: verBtn, stopPropagation() {} });
    assert.equal(versionToggles, 1, 'single version toggle click must fire onVersionToggle exactly once');

    const rowEl = { dataset: { trackId: 'trk-1' }, closest: (s) => s === '[data-track-id]' ? rowEl : null };
    listET.dispatchEvent('click', { target: rowEl, stopPropagation() {} });
    assert.equal(rowActivations, 1, 'single row click must fire onRowClick exactly once');

    v3.destroy();
    assert.equal(listET.listenerCount('click'), 0, 'destroy() must remove delegated click listener when transitioning to non-virtualized view');
    assert.equal(listET.listenerCount('contextmenu'), 0, 'destroy() must remove delegated contextmenu listener');
    assert.equal(listET.listenerCount('keydown'), 0, 'destroy() must remove delegated keydown listener');
  });

  it('1,300-track stress & 1280x900 <-> 768x1024 resize transitions cap DOM rows <= 50 and clean up scroll/resize listeners on destroy()', () => {
    const { sandbox, win, winET, contentCol, colET, container } = loadVirtualScrollSandbox();
    const tracks = Array.from({ length: 1300 }, (_, i) => ({
      id: 'trk-' + i,
      title: 'Track ' + i,
      artist: 'Artist ' + (i % 50),
      album: 'Album ' + (i % 20),
      duration: 210,
      format: 'FLAC'
    }));

    const countRows = () => (container.innerHTML.match(/data-track-index="/g) || []).length;
    const vtl = sandbox.renderVirtualizedTrackRows(container, tracks, { rowHeight: 64, bufferCount: 5 });
    assert.ok(countRows() > 0 && countRows() <= 50);
    assert.equal(vtl.getScrollTarget(), contentCol);

    win.innerWidth = 768;
    win.innerHeight = 1024;
    contentCol._overflowY = 'visible';
    contentCol.clientHeight = 81280;
    contentCol.offsetHeight = 81280;
    winET.dispatchEvent('resize');

    assert.equal(vtl.getScrollTarget(), win);
    assert.ok(countRows() > 0 && countRows() <= 50);
    assert.equal(colET.listenerCount('scroll'), 0);
    assert.equal(winET.listenerCount('scroll'), 1);

    win.innerWidth = 1280;
    win.innerHeight = 900;
    contentCol._overflowY = 'auto';
    contentCol.clientHeight = 900;
    contentCol.offsetHeight = 900;
    winET.dispatchEvent('resize');

    assert.equal(vtl.getScrollTarget(), contentCol);
    assert.ok(countRows() > 0 && countRows() <= 50);

    vtl.destroy();
    assert.equal(colET.listenerCount('scroll'), 0);
    assert.equal(winET.listenerCount('scroll'), 0);
    assert.equal(winET.listenerCount('resize'), 0);
  });
});
