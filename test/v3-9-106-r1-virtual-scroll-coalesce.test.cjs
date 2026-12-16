'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const virtualScrollSrc = fs.readFileSync(path.join(ROOT, 'virtual-scroll.js'), 'utf8');
const library = require(path.join(ROOT, 'library-utils.js'));
const { VirtualTrackList, calculateVirtualWindow, renderVirtualizedTrackRows } = require(path.join(ROOT, 'virtual-scroll.js'));

function extractFn(source, signature) {
  const start = source.indexOf(signature);
  assert.notEqual(start, -1, `Expected to find ${signature}`);
  const braceStart = source.indexOf('{', start);
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTpl = false;
  let escaped = false;
  for (let i = braceStart; i < source.length; i++) {
    const ch = source[i];
    if (escaped) { escaped = false; continue; }
    if (ch === '\\') { escaped = true; continue; }
    if (!inDouble && !inTpl && ch === "'") { inSingle = !inSingle; continue; }
    if (!inSingle && !inTpl && ch === '"') { inDouble = !inDouble; continue; }
    if (!inSingle && !inDouble && ch === '`') { inTpl = !inTpl; continue; }
    if (inSingle || inDouble || inTpl) continue;
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error(`Unterminated function ${signature}`);
}

function makeTracks(count) {
  const out = new Array(count);
  for (let i = 0; i < count; i++) {
    out[i] = {
      id: `trk-${i + 1}`,
      title: `Track ${String(i + 1).padStart(4, '0')}`,
      artist: `Artist ${(i % 25) + 1}`,
      album: `Album ${(i % 80) + 1}`,
      format: 'FLAC',
      sampleRate: 96000,
      bitDepth: 24,
      duration: 210,
      source: 'google'
    };
  }
  return out;
}

function makeMockElement(id = '') {
  const listeners = {};
  const classes = new Set();
  const children = [];
  let innerHtml = '';
  const el = {
    id,
    hidden: false,
    dataset: {},
    style: {},
    className: '',
    scrollTop: 0,
    clientHeight: 800,
    offsetHeight: 800,
    offsetTop: 0,
    offsetParent: {},
    children,
    _listeners: listeners,
    classList: {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      toggle: (c, force) => {
        if (force === undefined) {
          if (classes.has(c)) { classes.delete(c); return false; }
          classes.add(c); return true;
        }
        if (force) classes.add(c); else classes.delete(c);
        return Boolean(force);
      },
      contains: c => classes.has(c)
    },
    addEventListener(type, fn) {
      (listeners[type] = listeners[type] || []).push(fn);
    },
    removeEventListener(type, fn) {
      if (!listeners[type]) return;
      listeners[type] = listeners[type].filter(f => f !== fn);
    },
    dispatchEvent(ev) {
      const list = (listeners[ev.type] || []).slice();
      for (const fn of list) fn(ev);
      return true;
    },
    getBoundingClientRect() {
      return { top: 0, left: 0, right: 400, bottom: 800, width: 400, height: 800 };
    },
    querySelectorAll(sel) {
      if (sel === '[data-track-id]' || sel === '.track-row') {
        return [...innerHtml.matchAll(/data-track-index="\d+" data-track-id="([^"]+)"/g)].map(m => {
          const r = makeMockElement();
          r.dataset.trackId = m[1];
          return r;
        });
      }
      return [];
    },
    querySelector() { return null; },
    set innerHTML(val) {
      innerHtml = String(val);
      if (!innerHtml) children.length = 0;
    },
    get innerHTML() { return innerHtml; }
  };
  return el;
}

describe('v3.9.106 R1 — VirtualTrackList Resize/Height Clamp, Annotation Delegation, Coalesced Render & Selective Revision', () => {
  it('1. [R1-VirtualScroll] VirtualTrackList with 1,300 tracks renders <= 60 rows, clamps containerHeight on overflow-y:visible, and dynamically re-binds scroll target on 1280px <-> 768px resize', () => {
    const contentCol = makeMockElement('content-col');
    contentCol.clientHeight = 83200; // simulated unclipped overflow-y:visible height for 1,300 rows

    const container = makeMockElement('track-list');
    const winListeners = {};
    const mockWindow = {
      innerWidth: 1280,
      innerHeight: 800,
      scrollY: 0,
      getComputedStyle: () => ({ overflowY: 'auto' }),
      addEventListener(type, fn) { (winListeners[type] = winListeners[type] || []).push(fn); },
      removeEventListener(type, fn) {
        if (winListeners[type]) winListeners[type] = winListeners[type].filter(f => f !== fn);
      }
    };
    const mockDocument = {
      documentElement: { scrollTop: 0 },
      getElementById: id => (id === 'content-col' ? contentCol : (id === 'track-list' ? container : null))
    };

    const sandbox = {
      window: mockWindow,
      document: mockDocument,
      requestAnimationFrame: cb => cb(),
      setTimeout, clearTimeout, Math, Number, String, Array, Object, Boolean, Set, Map, parseInt, parseFloat
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(virtualScrollSrc, sandbox);

    const tracks1300 = makeTracks(1300);
    const inst = sandbox.renderVirtualizedTrackRows(container, tracks1300, { rowHeight: 64, bufferCount: 5 });
    const desktopRows = container.querySelectorAll('[data-track-id]').length;
    assert.ok(desktopRows > 0 && desktopRows <= 60, `Expected <= 60 DOM rows at 1280x800 even with clientHeight=83200, got ${desktopRows}`);
    assert.equal(inst._attachedScrollTarget, contentCol, 'Desktop >= 1024px with overflow-y:auto must attach scroll listener to #content-col');
    assert.equal((contentCol._listeners.scroll || []).length, 1);

    // Resize from 1280px -> 768px (tablet: #content-col switches to overflow-y: visible, window becomes scroll target)
    mockWindow.innerWidth = 768;
    mockWindow.innerHeight = 1024;
    mockWindow.getComputedStyle = () => ({ overflowY: 'visible' });
    (winListeners.resize || []).slice().forEach(fn => fn());

    assert.equal(inst._attachedScrollTarget, mockWindow, 'Resizing to 768px must re-bind _attachedScrollTarget to window');
    assert.equal((contentCol._listeners.scroll || []).length, 0, 'Old #content-col scroll listener must be detached on transition to window');
    assert.equal((winListeners.scroll || []).length, 1, 'Window scroll listener must be attached');
    const tabletRows = container.querySelectorAll('[data-track-id]').length;
    assert.ok(tabletRows > 0 && tabletRows <= 60, `Expected <= 60 DOM rows at 768x1024 with overflow-y:visible, got ${tabletRows}`);

    // Resize back 768px -> 1280px (#content-col returns to overflow-y:auto)
    mockWindow.innerWidth = 1280;
    mockWindow.innerHeight = 800;
    mockWindow.getComputedStyle = () => ({ overflowY: 'auto' });
    (winListeners.resize || []).slice().forEach(fn => fn());

    assert.equal(inst._attachedScrollTarget, contentCol, 'Resizing back to 1280px must re-bind scroll listener to #content-col');
    assert.equal((contentCol._listeners.scroll || []).length, 1);
    assert.equal((winListeners.scroll || []).length, 1, 'Window backup listener remains clean without duplication');

    // Destroy cleans up all listeners
    inst.destroy();
    assert.equal((contentCol._listeners.scroll || []).length, 0);
    assert.equal((winListeners.scroll || []).length, 0);
    assert.equal((winListeners.resize || []).length, 0);
  });

  it('2. [R1-Delegation] VirtualTrackList delegates [data-annotation-track-id] clicks via options.onAnnotationClick and metadataUI.open(t, "annotation") fallback', () => {
    const container = makeMockElement('track-list');
    const annotationCalls = [];
    const metadataUiCalls = [];

    const sandbox = {
      trackById: id => ({ id, title: 'Annotated Track' }),
      metadataUI: { open: (t, tab) => metadataUiCalls.push({ id: t.id, tab }) },
      window: { innerWidth: 1280, innerHeight: 800, addEventListener: () => {}, removeEventListener: () => {} },
      document: { getElementById: () => null },
      Math, Number, String, Array, Object, Boolean, Set, Map, parseInt, parseFloat
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(virtualScrollSrc, sandbox);

    const annBtn = {
      dataset: { annotationTrackId: 'trk-42' },
      getAttribute: k => (k === 'data-annotation-track-id' ? 'trk-42' : null)
    };
    const ev = {
      stopPropagation: () => {},
      target: {
        closest: sel => (sel === '[data-annotation-track-id]' ? annBtn : null)
      }
    };

    // Case A: custom onAnnotationClick callback
    const instA = new sandbox.VirtualTrackList(container, {
      onAnnotationClick: trackId => annotationCalls.push(trackId)
    });
    container.dispatchEvent({ type: 'click', ...ev });
    assert.deepEqual(annotationCalls, ['trk-42']);
    assert.equal(metadataUiCalls.length, 0);
    instA.destroy();

    // Case B: fallback to metadataUI.open(t, 'annotation')
    const instB = new sandbox.VirtualTrackList(container, {});
    container.dispatchEvent({ type: 'click', ...ev });
    assert.deepEqual(metadataUiCalls, [{ id: 'trk-42', tab: 'annotation' }]);
    instB.destroy();
  });

  it('3. [R1-RenderTrackRows] renderTrackRows skips per-row querySelectorAll listeners when > 40 tracks while preserving handleTrackRowActivation & clearing _virtualTrackList on view change', () => {
    const trackRowsSigSrc = extractFn(html, 'function trackRowsSignature(tracks)');
    const recordRenderSrc = extractFn(html, 'function recordTrackRowsRender(ms, rows, skipped)');
    const renderTrackRowsSrc = extractFn(html, 'function renderTrackRows(tracks)');

    const listEl = makeMockElement('track-list');
    let querySelectorAllCalledCount = 0;
    const origQsa = listEl.querySelectorAll.bind(listEl);
    listEl.querySelectorAll = sel => {
      if (sel !== '[data-track-id]') querySelectorAllCalledCount++;
      return origQsa(sel);
    };

    const playedIds = [];
    const virtCalls = [];
    const state = {
      sortAsc: true,
      groupBy: 'none',
      query: '',
      currentId: null,
      queueTrackIds: [],
      expandedVersions: new Set(),
      tracks: makeTracks(1300),
      activeView: 'songs',
      trackScope: null,
      currentCollectionEntry: null,
      albumCovers: new Map()
    };

    const sandbox = {
      state,
      $: id => (id === 'track-list' ? listEl : null),
      library,
      groupTracks: library.groupTracks,
      quality: () => ({ label: 'HI-RES', tone: '' }),
      escapeHtml: v => String(v == null ? '' : v),
      sourceLabel: s => s || 'local',
      formatTime: sec => `${sec}s`,
      renderQueue: () => {},
      updateCurrentTrackIndicator: () => {},
      metadataUI: { open: () => {} },
      addToQueue: () => {},
      handlePlayNext: () => {},
      handleAppendQueue: () => {},
      removeFromQueue: () => {},
      playTrack: id => playedIds.push(id),
      setupAudio: () => {},
      applyOptimisticPlaybackUi: () => {},
      displayTrack: () => {},
      usesFirstSliceCache: () => false,
      firstSliceCacheText: () => '',
      formatDecodeAudit: () => '',
      renderVirtualizedTrackRows: (container, tracks, opts) => {
        virtCalls.push({ count: tracks.length, opts });
        return renderVirtualizedTrackRows(container, tracks, {
          ...opts,
          scrollTop: 0,
          containerHeight: 800
        });
      },
      performance: { now: () => 10 },
      Intl, Map, Set, Array, String, Number, Boolean, Object, Date
    };

    vm.runInNewContext([trackRowsSigSrc, recordRenderSrc, renderTrackRowsSrc].join('\n'), sandbox);

    sandbox.renderTrackRows(state.tracks);
    assert.equal(virtCalls.length, 1);
    assert.equal(virtCalls[0].count, 1300);
    assert.equal(typeof virtCalls[0].opts.onAnnotationClick, 'function');
    assert.equal(typeof virtCalls[0].opts.onRowClick, 'function');
    assert.equal(querySelectorAllCalledCount, 0, 'Virtualized renderTrackRows (> 40) must skip per-row querySelectorAll listener loops');
    assert.equal(listEl.dataset.trackRowsSignature.length > 0, true);
    const domRows = listEl.querySelectorAll('[data-track-id]');
    assert.ok(domRows.length > 0 && domRows.length <= 60, `Expected <= 60 DOM rows, got ${domRows.length}`);

    // Verify handleTrackRowActivation via onRowClick
    virtCalls[0].opts.onRowClick('trk-55');
    assert.deepEqual(playedIds, ['trk-55'], 'onRowClick must invoke handleTrackRowActivation -> playTrack');

    // Verify #track-list clearing logic in renderTracks & showArtistAlbumsView
    const renderTracksSrc = extractFn(html, 'function renderTracks()');
    const showArtistAlbumsSrc = extractFn(html, 'function showArtistAlbumsView(artistEntry)');
    assert.ok(renderTracksSrc.includes('tlClear._virtualTrackList.destroy()') && renderTracksSrc.includes('delete tlClear.dataset.trackRowsSignature'),
      'renderTracks non-row branch must destroy _virtualTrackList and delete trackRowsSignature');
    assert.ok(showArtistAlbumsSrc.includes('tlClear._virtualTrackList.destroy()') && showArtistAlbumsSrc.includes('delete tlClear.dataset.trackRowsSignature'),
      'showArtistAlbumsView must destroy _virtualTrackList and delete trackRowsSignature');
  });

  it('4. [R1-Coalesce] scheduleTrackRender coalesces background enrichment renders (900ms batch) and defers songs while scrolling', () => {
    const schedSrc = extractFn(html, 'function scheduleTrackRender()');
    const scheduledTimers = [];
    let nextTimerId = 1;
    let renderCalls = 0;

    const sandbox = {
      isUserScrolling: false,
      pendingBackgroundTrackRender: false,
      trackRenderTimer: null,
      trackRenderTimerBg: false,
      cloudMetadataActive: 1,
      cloudMetadataQueue: [{ id: 'g-2' }],
      state: { activeView: 'songs', trackScope: null },
      renderTracks: () => { renderCalls++; },
      setTimeout: (fn, ms) => {
        const id = nextTimerId++;
        scheduledTimers.push({ id, fn, ms, cleared: false });
        return id;
      },
      clearTimeout: id => {
        const t = scheduledTimers.find(x => x.id === id);
        if (t) t.cleared = true;
      },
      Array, Boolean
    };

    vm.runInNewContext(`let trackRenderTimer = null; let trackRenderTimerBg = false;\n${schedSrc}`, sandbox);

    // 1. Trigger 5 rapid background enrichment calls -> only ONE 900ms timer scheduled
    for (let i = 0; i < 5; i++) sandbox.scheduleTrackRender();
    assert.equal(scheduledTimers.length, 1, 'Background enrichment renders must coalesce into a single 900ms timer');
    assert.equal(scheduledTimers[0].ms, 900);
    assert.equal(renderCalls, 0);

    // Fire timer -> renderTracks called once
    scheduledTimers[0].fn();
    assert.equal(renderCalls, 1);

    // 2. User scrolling in 'songs' view defers render without scheduling timer
    sandbox.isUserScrolling = true;
    sandbox.scheduleTrackRender();
    assert.equal(sandbox.pendingBackgroundTrackRender, true);
    assert.equal(scheduledTimers.length, 1);

    // 3. Normal (non-background) render uses 180ms debounce
    sandbox.isUserScrolling = false;
    sandbox.cloudMetadataActive = 0;
    sandbox.cloudMetadataQueue = [];
    sandbox.scheduleTrackRender();
    assert.equal(scheduledTimers.length, 2);
    assert.equal(scheduledTimers[1].ms, 180);
  });

  it('5. [R1-Revision] enrichCloudTrack does NOT increment trackMetadataRevision on cover/LRC-only updates, and DOES increment when filterable metadata changes', async () => {
    const enrichSrc = extractFn(html, 'async function enrichCloudTrack(track)');
    let filterUpdates = 0;
    let scheduledRenders = 0;
    const persistCalls = [];

    const sandbox = {
      trackMetadataRevision: 10,
      filterOptionsSignature: 'sig-v1',
      cloudMetadataBackoffMs: 500,
      cloudMetadataQueue: [],
      state: { albumCovers: new Map(), tracks: [] },
      library,
      allSettledCompat: promises => Promise.all(promises.map(p => Promise.resolve(p).then(v => ({ status: 'fulfilled', value: v }), r => ({ status: 'rejected', reason: r })))),
      cloudTagRequest: async t => t._mockTags || null,
      googleThumbnail: async t => t._mockCover || null,
      microsoftThumbnail: async () => null,
      fetchCloudSidecarLrc: async t => t._mockLrc || { status: 'not_found' },
      normalizeCoverImage: async c => c,
      syncAlbumCoversImmediate: () => {},
      broadcastCoverUpdate: () => {},
      updateMetadataFilters: () => { filterUpdates++; },
      scheduleTrackRender: () => { scheduledRenders++; },
      queueCloudCatalogPersist: t => persistCalls.push(t.id),
      isCloudMetadataRateLimitError: () => false,
      String, Number, Boolean, Object, Array, Promise, Uint8Array, btoa: s => s
    };

    vm.runInNewContext(enrichSrc, sandbox);

    // Case A: Cover + LRC check only (metadataLoaded already true, title/artist/album/genre unchanged)
    const trCoverLrcOnly = {
      id: 'g-1',
      source: 'google',
      title: 'Blue Train',
      artist: 'John Coltrane',
      album: 'Blue Train',
      genre: 'Jazz',
      metadataLoaded: true,
      _replayGainChecked: true,
      cover: '',
      _mockCover: 'https://lh3.googleusercontent.com/cover1',
      _mockLrc: { status: 'not_found' }
    };
    await sandbox.enrichCloudTrack(trCoverLrcOnly);
    assert.equal(trCoverLrcOnly.cover, 'https://lh3.googleusercontent.com/cover1');
    assert.equal(trCoverLrcOnly._checkedDriveLrc, true);
    assert.equal(sandbox.trackMetadataRevision, 10, 'Cover/LRC-only update must NOT churn trackMetadataRevision');
    assert.equal(filterUpdates, 0, 'Cover/LRC-only update must NOT rebuild <select> filters');
    assert.equal(scheduledRenders, 1);

    // Case B: Filterable tag change (artist/album updated)
    const trTagUpdate = {
      id: 'g-2',
      source: 'google',
      title: '02 - Track',
      artist: 'Unknown Artist',
      album: 'Unknown Album',
      metadataLoaded: false,
      cover: 'existing',
      _mockTags: { title: 'Giant Steps', artist: 'John Coltrane', album: 'Giant Steps', genre: 'Jazz' }
    };
    await sandbox.enrichCloudTrack(trTagUpdate);
    assert.equal(sandbox.trackMetadataRevision, 11, 'Filterable metadata update MUST increment trackMetadataRevision');
    assert.equal(filterUpdates, 1, 'Filterable metadata update MUST call updateMetadataFilters');
    assert.equal(scheduledRenders, 2);
  });
});
