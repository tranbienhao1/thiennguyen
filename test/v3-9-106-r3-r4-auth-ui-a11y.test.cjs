'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const gradle = fs.readFileSync(path.join(ROOT, 'android', 'app', 'build.gradle.kts'), 'utf8');
const mainJava = fs.readFileSync(
  path.join(ROOT, 'android', 'app', 'src', 'main', 'java', 'com', 'nocturne', 'audiophile', 'MainActivity.java'),
  'utf8'
);
const publishRelease = fs.readFileSync(path.join(ROOT, '.agent', 'publish-release.cjs'), 'utf8');
const library = require(path.join(ROOT, 'library-utils.js'));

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

function makeMockEl(id = '') {
  const classes = new Set();
  const attrs = {};
  const listeners = {};
  return {
    id,
    hidden: false,
    textContent: '',
    value: '',
    innerHTML: '',
    dataset: {},
    children: [],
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
    setAttribute: (k, v) => { attrs[k] = String(v); },
    getAttribute: k => (k in attrs ? attrs[k] : null),
    addEventListener: (t, fn) => { (listeners[t] = listeners[t] || []).push(fn); },
    querySelectorAll: () => [],
    querySelector: () => null
  };
}

describe('v3.9.106 R3/R4/R5 — MSAL CDN, Zone/EQ Controls, Live Radio, Album Parity, Responsive/A11y & Version Alignment', () => {
  it('1. [R3-MSAL] index.html uses live jsDelivr MSAL v2.39.0 + unpkg fallback, and MainActivity.java intercepts unpkg.com offline', async () => {
    assert.equal(html.includes('alcdn.msauth.net/browser/2.38.3'), false, 'Dead alcdn.msauth.net v2.38.3 URL must be removed');
    assert.ok(
      html.includes('<script async src="https://cdn.jsdelivr.net/npm/@azure/msal-browser@2.39.0/lib/msal-browser.min.js"></script>'),
      'index.html must load live jsDelivr MSAL v2.39.0 asynchronously'
    );
    assert.ok(
      html.includes('https://unpkg.com/@azure/msal-browser@2.39.0/lib/msal-browser.min.js'),
      'index.html must provide unpkg.com MSAL v2.39.0 fallback'
    );

    // Behavioral VM test of loadMsalScript fallback from jsDelivr -> unpkg
    const msalStart = html.indexOf('let msalScriptPromise = null;');
    const msalEnd = html.indexOf('async function connectMicrosoft()', msalStart);
    assert.ok(msalStart !== -1 && msalEnd > msalStart);
    const msalSrc = html.slice(msalStart, msalEnd);
    const loadedSrcs = [];
    const mockWin = {};
    const sandbox = {
      window: mockWin,
      document: {
        head: {
          appendChild: script => {
            loadedSrcs.push(script.src);
            if (script.src.includes('cdn.jsdelivr.net')) {
              setImmediate(() => script.onerror());
            } else {
              mockWin.msal = { PublicClientApplication: function () {} };
              setImmediate(() => script.onload());
            }
          }
        },
        createElement: () => ({ src: '', async: false, remove: () => {} })
      },
      Promise, Error, setTimeout, clearTimeout
    };
    vm.runInNewContext(msalSrc, sandbox);
    const msalApi = await sandbox.loadMsalScript();
    assert.equal(typeof msalApi.PublicClientApplication, 'function');
    assert.deepEqual(loadedSrcs, [
      'https://cdn.jsdelivr.net/npm/@azure/msal-browser@2.39.0/lib/msal-browser.min.js',
      'https://unpkg.com/@azure/msal-browser@2.39.0/lib/msal-browser.min.js'
    ]);

    // MainActivity.java offline intercept
    assert.ok(
      mainJava.includes('host.contains("alcdn.msauth.net")') &&
      mainJava.includes('host.contains("cdn.jsdelivr.net")') &&
      mainJava.includes('host.contains("unpkg.com")'),
      'MainActivity.java must intercept alcdn.msauth.net, cdn.jsdelivr.net, and unpkg.com when offline'
    );
  });

  it('2. [R3-Zone-EQ] window.toggleZoneModal exported without duplicate inline onclick on #zone-idle-pill, and #header-eq-btn binds single toggleEqPanel listener', () => {
    const pillMatch = html.match(/<button[^>]*id="zone-idle-pill"[^>]*>/);
    assert.ok(pillMatch, '#zone-idle-pill must exist');
    assert.equal(pillMatch[0].includes('onclick='), false, '#zone-idle-pill must NOT have duplicate inline onclick handler');

    const zoneStart = html.indexOf('function toggleZoneModal(open)');
    const zoneEnd = html.indexOf('// ── Roon Luxe UI Functions', zoneStart);
    assert.ok(zoneStart !== -1 && zoneEnd > zoneStart);
    const zoneBlock = html.slice(zoneStart, zoneEnd);
    assert.ok(zoneBlock.includes('window.toggleZoneModal = toggleZoneModal'), 'window.toggleZoneModal must be exported');

    // Behavioral check of window.toggleZoneModal
    const zoneModal = makeMockEl('zone-modal');
    zoneModal.classList.add('hidden');
    let listRendered = 0;
    let bridgeUpdated = 0;
    const zSandbox = {
      $: id => (id === 'zone-modal' ? zoneModal : null),
      window: {},
      renderZoneModalList: () => { listRendered++; },
      updateRoonBridgeUI: () => { bridgeUpdated++; }
    };
    vm.runInNewContext(zoneBlock, zSandbox);
    assert.equal(typeof zSandbox.window.toggleZoneModal, 'function');
    zSandbox.window.toggleZoneModal(true);
    assert.equal(zoneModal.classList.contains('hidden'), false);
    assert.equal(listRendered, 1);
    assert.equal(bridgeUpdated, 1);
    zSandbox.window.toggleZoneModal(false);
    assert.equal(zoneModal.classList.contains('hidden'), true);

    // #header-eq-btn must have exactly 1 click listener directly calling toggleEqPanel (no $('eq-button').click() delegation)
    const hdrEqBindings = [...html.matchAll(/(?:hdrEq|\$\(['"]header-eq-btn['"]\))[\s\S]{0,80}addEventListener\(\s*['"]click['"]/g)];
    const safeOnHdrEq = [...html.matchAll(/safeOn\(\$\(['"]header-eq-btn['"]\)\s*,\s*['"]click['"]/g)];
    assert.equal(hdrEqBindings.length + safeOnHdrEq.length, 1, '#header-eq-btn must have exactly 1 click listener (no double-toggle)');
    assert.ok(
      html.includes("const hdrEq = $('header-eq-btn'); if (hdrEq) hdrEq.addEventListener('click', toggleEqPanel);"),
      '#header-eq-btn must directly call toggleEqPanel instead of delegating to hidden #eq-button'
    );
  });

  it('3. [R3-Radio-Parity] setLibraryView supports radio, renderTracks handles #radio-view-panel & hides it on non-radio views, and Home/My Albums share album count parity', () => {
    const saveSrc = extractFn(html, 'function saveViewScroll()');
    const restoreSrc = extractFn(html, 'function restoreViewScroll()');
    const setViewSrc = extractFn(html, 'function setLibraryView(view)');

    const contentCol = { scrollTop: 0 };
    const state = { activeView: 'home', viewScroll: {}, trackScope: null, groupBy: 'none', recentHistory: [] };
    let renders = 0;
    const vSandbox = {
      state,
      $: id => (id === 'content-col' ? contentCol : null),
      pickFolder: () => {},
      renderTracks: () => { renders++; },
      readHistory: () => {},
      setSidebarOpen: () => {},
      window: { matchMedia: () => ({ matches: false }) },
      console
    };
    vm.runInNewContext([saveSrc, restoreSrc, setViewSrc].join('\n'), vSandbox);

    vSandbox.setLibraryView('radio');
    assert.equal(state.activeView, 'radio', 'setLibraryView("radio") must preserve activeView = "radio"');
    assert.equal(renders, 1);

    // Verify renderTracks + real renderCollectionCards handle 'radio' view, hide #radio-view-panel on non-radio views, and preserve album count parity
    const renderTracksSrc = extractFn(html, 'function renderTracks()');
    const renderCardsSrc = extractFn(html, 'function renderCollectionCards(tracks)');
    const els = {};
    [
      'clear-filters-btn', 'album-hero', 'all-count', 'radio-view-panel',
      'collection-grid', 'track-list', 'track-list-header', 'empty-state',
      'recent-section', 'context-row', 'filter-controls', 'roon-focus-bar',
      'play-library-button', 'home-view', 'library-view', 'list-title',
      'page-title', 'visible-count', 'artist-total', 'album-total', 'song-total',
      'focus-button', 'focus-heart', 'sort-button', 'content-col'
    ].forEach(id => { els[id] = makeMockEl(id); });
    els['radio-view-panel'].classList.add('hidden');
    els['radio-view-panel'].hidden = true;

    const tracksSample = [
      { id: 'a1', title: 'Track 1', artist: 'Miles Davis', album: 'Kind of Blue', albumArtist: 'Miles Davis', source: 'local' },
      { id: 'a2', title: 'Track 2', artist: 'Miles Davis', album: 'Kind of Blue', albumArtist: 'Miles Davis', source: 'local' },
      { id: 'a3', title: 'Track 3', artist: 'John Coltrane', album: 'Giant Steps', albumArtist: 'John Coltrane', source: 'local' },
      { id: 'a4', title: 'Track 4', artist: 'Bill Evans', album: 'Sunday at the Village Vanguard', albumArtist: 'Bill Evans', source: 'local' }
    ];
    const rtState = {
      activeView: 'radio',
      tracks: tracksSample,
      albumCovers: new Map(),
      artistPortraits: new Map(),
      recentHistory: [],
      trackScope: null,
      selectedArtistEntry: null,
      currentCollectionEntry: null,
      focusOnly: false,
      query: '',
      sourceFilter: 'all',
      artist: '*',
      album: '*',
      artistFilter: '*',
      albumFilter: '*',
      focusFilter: 'all',
      collectionSort: 'artist',
      collectionAscending: true,
      fiioDapMode: false
    };

    const rtSandbox = {
      state: rtState,
      $: id => els[id] || null,
      safeClass: (el, op, cls) => { if (el && el.classList && el.classList[op]) el.classList[op](cls); },
      isUserScrolling: false,
      pendingBackgroundTrackRender: false,
      lastCollectionStructureKey: '',
      failedNativeCovers: new Set(),
      IS_LEGACY_ANDROID: false,
      LAZY_COVER_PLACEHOLDER_SRC: '',
      library,
      escapeHtml: v => String(v == null ? '' : v),
      isFavorite: () => false,
      observeLazyCovers: () => {},
      queueOnlineAlbumCover: () => {},
      queueOnlineArtistPortrait: () => {},
      updateMetadataFilters: () => {},
      renderFocusBar: () => {},
      filteredTracks: () => rtState.tracks,
      renderRecentTracks: () => {},
      renderRadioViewPanel: () => {},
      renderQueue: () => {},
      getCachedLibraryCollections: trs => library.buildLibraryCollections(trs),
      updateCurrentTrackIndicator: () => {},
      renderTrackRows: () => {},
      document: { querySelectorAll: () => [] },
      Boolean, String, Array, Map, Set, Number
    };
    vm.runInNewContext([renderCardsSrc, renderTracksSrc].join('\n'), rtSandbox);

    // 1. Radio view
    rtSandbox.renderTracks();
    assert.equal(els['radio-view-panel'].hidden, false);
    assert.equal(els['radio-view-panel'].classList.contains('hidden'), false);
    assert.equal(els['list-title'].textContent, 'Live Radio');
    assert.equal(els['page-title'].textContent, 'My Live Radio');
    assert.equal(els['collection-grid'].classList.contains('hidden'), true);
    assert.equal(els['track-list'].classList.contains('hidden'), true);

    // 2. Switch to Songs view -> #radio-view-panel hidden, #album-total === 3
    rtState.activeView = 'songs';
    rtSandbox.renderTracks();
    assert.equal(els['radio-view-panel'].hidden, true);
    assert.equal(els['radio-view-panel'].classList.contains('hidden'), true);
    const songsAlbumTotal = String(els['album-total'].textContent);
    assert.equal(songsAlbumTotal, '3');

    // 3. Switch to Albums view -> #album-total === My Albums visible count === rendered .collection-card count
    rtState.activeView = 'albums';
    rtSandbox.renderTracks();
    assert.equal(String(els['album-total'].textContent), songsAlbumTotal, 'Home/Songs #album-total must match My Albums count');
    assert.equal(els['visible-count'].textContent, `${songsAlbumTotal} albums`);
    const renderedCards = (els['collection-grid'].innerHTML.match(/class="collection-card"/g) || []).length;
    assert.equal(renderedCards, Number(songsAlbumTotal), 'Rendered album cards must match #album-total');
  });

  it('4. [R4-Responsive-A11y] Visible #sidebar-toggle at 768x1024, inline #search at <=640px + 639.98px focus, "<" button, #settings-modal spacing, bottom-right #update-banner, single <main>/<h1> & aria-labels', () => {
    // 4.1 #sidebar-toggle & #sidebar-toggle-icon non-zero font-size
    assert.equal(/#sidebar-toggle(?:-icon)?[^{]*\{[^}]*font-size:\s*0\b/.test(html), false, '#sidebar-toggle / #sidebar-toggle-icon must NOT have font-size:0');
    assert.ok(html.includes('#sidebar-toggle{display:none;width:34px;height:34px;border:0;background:transparent;color:#ddd;font-size:20px;line-height:1} #sidebar-toggle-icon{font-size:20px;line-height:1}'));
    assert.ok(html.includes('#sidebar-toggle{display:inline-grid;place-items:center;min-width:44px;min-height:44px;font-size:20px;line-height:1}#sidebar-toggle-icon{font-size:20px;line-height:1}'));

    // 4.2 #search inline CSS at max-width: 640px + #header-search 639.98px breakpoint
    assert.ok(html.includes('#search{position:static;width:clamp(110px,24vw,175px);max-width:100%}'), '@media(max-width:640px) must keep #search inline without left overflow');
    assert.ok(html.includes("window.matchMedia('(max-width: 639.98px)').matches ? $('search-mobile') : $('search')"), '#header-search must use 639.98px breakpoint so 640px focuses #search');

    // 4.3 "Trước" button renders single "<" (HTML entity &lt;, not &amp;lt;)
    assert.ok(html.includes('aria-label="Trước">&lt;</button>'), '"Trước" button must render < via single &lt;');
    assert.equal(html.includes('aria-label="Trước">&amp;lt;</button>'), false, '"Trước" button must not double-escape &lt;');

    // 4.4 #settings-modal header spacing
    assert.ok(html.includes('#settings-modal>div>div:first-child { position:sticky;top:0;z-index:2;margin:-1.25rem -1.25rem 1rem;'));
    assert.ok(html.includes('@media (min-width:640px) { #settings-modal>div>div:first-child { margin:-1.75rem -1.75rem 1.25rem;'));

    // 4.5 #update-banner explicit bottom-right CSS
    assert.ok(html.includes('#update-banner { top:auto;bottom:7rem;left:auto;right:1rem;width:min(92vw,420px);transform:none; }'));
    assert.equal(/<div id="update-banner"[^>]*\btop-4\b/.test(html), false, '#update-banner must not use top-4');

    // 4.6 Single <main> and single <h1>
    const mainMatches = html.match(/<main\b/gi) || [];
    const h1Matches = html.match(/<h1\b/gi) || [];
    assert.equal(mainMatches.length, 1, `Expected exactly 1 <main> landmark, found ${mainMatches.length}`);
    assert.equal(h1Matches.length, 1, `Expected exactly 1 <h1> heading, found ${h1Matches.length}`);
    assert.ok(html.includes('<main id="app-shell"'));
    assert.ok(html.includes('<h1 id="home-heading">Hi, ROON</h1>'));
    assert.ok(html.includes('<div id="room-main"'));
    assert.ok(html.includes('#listening-room #room-main>div:first-child'));
    assert.ok(html.includes('<span id="page-title">'));
    assert.ok(html.includes('<h2 id="room-title"'));
    assert.ok(html.includes('<h2 id="fullscreen-title"'));

    // 4.7 Transport aria-labels & preserved user-scalable=no
    ['favorite-button', 'eq-button', 'shuffle-button', 'repeat-button', 'ab-loop-btn', 'speed-btn', 'open-listening-room'].forEach(id => {
      const m = html.match(new RegExp(`<button[^>]*id="${id}"[^>]*>`));
      assert.ok(m && /aria-label="[^"]+"/.test(m[0]), `#${id} must include descriptive aria-label`);
    });
    assert.ok(html.includes('user-scalable=no'), 'viewport meta must preserve user-scalable=no for existing FiiO test invariant');
  });

  it('5. [R5-Version] Version 3.9.106 & versionCode 160 aligned across index.html, sw.js (with // History:), build.gradle.kts (with // History:), and .agent/publish-release.cjs', () => {
    assert.ok(html.includes('FiiO M11S · v3.9.106'), 'index.html badge must display v3.9.106');
    assert.ok(sw.includes("const CACHE_VERSION = 'v3.9.106'; // History:"), 'sw.js CACHE_VERSION must be v3.9.106 with // History:');
    assert.ok(sw.includes("const CACHE_NAME = 'nocturne-v3.9.106'; // History:"), 'sw.js CACHE_NAME must be nocturne-v3.9.106 with // History:');
    assert.ok(gradle.includes('versionCode = 160 // History:'), 'build.gradle.kts versionCode must be 160 with // History:');
    assert.ok(gradle.includes('versionName = "3.9.106" // History:'), 'build.gradle.kts versionName must be "3.9.106" with // History:');
    assert.ok(publishRelease.includes("'v3.9.106'"), '.agent/publish-release.cjs must reference v3.9.106');
    assert.doesNotThrow(() => new vm.Script(publishRelease), '.agent/publish-release.cjs must be syntactically valid');
  });
});
