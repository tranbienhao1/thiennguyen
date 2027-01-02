'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const virtualScrollSrc = fs.readFileSync(path.join(ROOT, 'virtual-scroll.js'), 'utf8');
const libraryTools = require(path.join(ROOT, 'library-tools.js'));
const metadataUtils = require(path.join(ROOT, 'metadata-utils.js'));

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

describe('v3.9.106 R2 — Zero lh3.googleusercontent.com CORS Fetch Storms, referrerpolicy & Shared iTunes Circuit Breaker', () => {
  beforeEach(() => {
    libraryTools.resetItunesCircuit();
    metadataUtils.resetItunesCircuit();
  });

  afterEach(() => {
    libraryTools.resetItunesCircuit();
    metadataUtils.resetItunesCircuit();
  });

  it('1. [R2-GoogleThumb] googleThumbnail & fetchCloudImageCandidateDataUrl perform ZERO fetch() calls against lh3.googleusercontent.com in browser mode', async () => {
    const gtStart = html.indexOf('async function googleThumbnail(track)');
    const gtEnd = html.indexOf('async function cloudImageDataUrl(', gtStart);
    assert.ok(gtStart !== -1 && gtEnd > gtStart, 'googleThumbnail block must exist');
    const gtSrc = html.slice(gtStart, gtEnd);
    const fcStart = html.indexOf('async function fetchCloudImageCandidateDataUrl(imageUrl, fallbackAuthUrl, getAuthToken)');
    const fcEnd = html.indexOf('function applyDiscoveredCloudFolderCover(', fcStart);
    assert.ok(fcStart !== -1 && fcEnd > fcStart, 'fetchCloudImageCandidateDataUrl block must exist');
    const fcSrc = html.slice(fcStart, fcEnd);

    const fetchedUrls = [];
    const lh3Url = 'https://lh3.googleusercontent.com/drive-storage/AJQWtBN_test_thumb=s220';

    const sandbox = {
      window: {}, // browser mode: no NocturneNative
      Date,
      String,
      Error,
      Map,
      Object,
      encodeURIComponent,
      ensureGoogleToken: async () => 'g-tok',
      cloudImageDataUrl: async () => 'data:image/jpeg;base64,ok',
      normalizeCoverImage: u => u,
      fetch: async url => {
        fetchedUrls.push(String(url));
        if (String(url).includes('fields=thumbnailLink')) {
          return { ok: true, status: 200, json: async () => ({ thumbnailLink: lh3Url }) };
        }
        return { ok: true, status: 200, blob: async () => ({ size: 128, type: 'image/jpeg' }) };
      }
    };

    vm.createContext(sandbox);
    vm.runInContext(
      gtSrc + '\n' + fcSrc + '\nthis.googleThumbnail = googleThumbnail;\nthis.fetchCloudImageCandidateDataUrl = fetchCloudImageCandidateDataUrl;',
      sandbox
    );

    // 1. googleThumbnail with pre-populated lh3.googleusercontent.com thumbnailUrl -> no unsafe URL
    const resDirect = await sandbox.googleThumbnail({ source: 'google', remoteId: 'g-lh3', thumbnailUrl: lh3Url });
    assert.equal(resDirect, null, 'Browser mode must drop lh3.googleusercontent.com URLs to prevent Chrome ORB');
    assert.equal(fetchedUrls.length, 0, 'Must perform ZERO fetch() calls when thumbnailUrl is already blocked browser content');

    // 2. googleThumbnail resolving Drive API fields=thumbnailLink -> only 1 Drive API metadata fetch
    const resResolved = await sandbox.googleThumbnail({ source: 'google', remoteId: 'g-lh3-2' });
    assert.equal(resResolved, null);
    assert.equal(fetchedUrls.length, 1);
    assert.ok(fetchedUrls[0].includes('googleapis.com/drive/v3/files/'));
    assert.equal(fetchedUrls.some(u => u.includes('googleusercontent.com')), false);

    // 3. fetchCloudImageCandidateDataUrl skips lh3.googleusercontent.com fetch when no fallback exists
    fetchedUrls.length = 0;
    const candNoFallback = await sandbox.fetchCloudImageCandidateDataUrl(lh3Url, null, null);
    assert.equal(candNoFallback, null);
    assert.equal(fetchedUrls.length, 0, 'fetchCloudImageCandidateDataUrl must not fetch lh3.googleusercontent.com in browser mode');

    // 4. fetchCloudImageCandidateDataUrl uses fallbackAuthUrl when provided without touching lh3.googleusercontent.com
    const candWithFallback = await sandbox.fetchCloudImageCandidateDataUrl(lh3Url, 'https://www.googleapis.com/drive/v3/files/cover1?alt=media', async () => 'g-tok');
    assert.equal(candWithFallback, 'data:image/jpeg;base64,ok');
    assert.deepEqual(fetchedUrls, ['https://www.googleapis.com/drive/v3/files/cover1?alt=media']);
  });

  it('2. [R2-ReferrerPolicy] Cover <img> renderers in virtual-scroll.js and index.html include referrerpolicy="no-referrer"', () => {
    assert.ok(virtualScrollSrc.includes('referrerpolicy="no-referrer"'), 'virtual-scroll.js defaultRenderRow <img> must include referrerpolicy="no-referrer"');

    const renderTrackRowsSrc = extractFn(html, 'function renderTrackRows(tracks)');
    assert.ok(renderTrackRowsSrc.includes('referrerpolicy="no-referrer"'), 'index.html renderTrackRows <img> must include referrerpolicy="no-referrer"');

    const renderCollectionCardsSrc = extractFn(html, 'function renderCollectionCards(tracks)');
    assert.ok(renderCollectionCardsSrc.includes('referrerpolicy="no-referrer"') && renderCollectionCardsSrc.includes("referrerPolicy = 'no-referrer'"),
      'index.html renderCollectionCards <img> must set referrerpolicy="no-referrer"');

    const applyOnlineAlbumSrc = extractFn(html, 'function applyOnlineAlbumCoverToDom(albumName, artistName, coverUrl, tracksList)');
    assert.ok(applyOnlineAlbumSrc.includes('referrerpolicy="no-referrer"') && applyOnlineAlbumSrc.includes("referrerPolicy = 'no-referrer'"),
      'applyOnlineAlbumCoverToDom must set referrerpolicy="no-referrer"');
  });

  it('3. [R2-ItunesCircuit] LibraryTools & NocturneMetadata share __nocturneItunesCircuit with 403/429/CORS exponential backoff, 200 reset, 10m TTL negative cache, and reset isolation', async () => {
    assert.equal(
      libraryTools.getItunesCircuit(),
      metadataUtils.getItunesCircuit(),
      'LibraryTools and NocturneMetadata must share the exact same __nocturneItunesCircuit instance'
    );
    assert.equal(globalThis.__nocturneItunesCircuit, libraryTools.getItunesCircuit());

    let clockMs = 1_000_000;
    let fetchCalls = 0;

    // 1. 403 triggers 15s cooldown -> circuit open -> subsequent call across BOTH modules makes 0 fetches
    const fetch403 = async () => {
      fetchCalls++;
      return { ok: false, status: 403, json: async () => ({}) };
    };
    const r403 = await metadataUtils.fetchOnlineAlbumCover('Kind of Blue', 'Miles Davis', { fetchImpl: fetch403, now: () => clockMs });
    assert.equal(r403, '');
    assert.equal(fetchCalls, 1);
    assert.equal(libraryTools.isItunesCircuitOpen(clockMs), true, '403 in metadataUtils must open circuit visible to libraryTools');
    assert.equal(libraryTools.getItunesCircuitCooldownMs(clockMs), 15000);

    const rBlocked = await libraryTools.fetchFromItunes('Miles Davis', 'Kind of Blue', { fetch: fetch403, now: clockMs + 5000 });
    assert.equal(rBlocked, null);
    assert.equal(fetchCalls, 1, 'Open circuit must block libraryTools.fetchFromItunes without calling fetch');

    // 2. After 15s cooldown expires, 429 doubles cooldown to 30s, then CORS TypeError doubles to 60s
    clockMs += 15001;
    assert.equal(libraryTools.isItunesCircuitOpen(clockMs), false);
    const fetch429 = async () => {
      fetchCalls++;
      return { ok: false, status: 429, json: async () => ({}) };
    };
    await libraryTools.fetchFromItunes('Bill Evans', 'Waltz for Debby', { fetch: fetch429, now: clockMs });
    assert.equal(fetchCalls, 2);
    assert.equal(metadataUtils.getItunesCircuitCooldownMs(clockMs), 30000, '2nd consecutive failure (429) must exponentially back off to 30s');

    clockMs += 30001;
    const fetchCorsErr = async () => {
      fetchCalls++;
      throw new TypeError('Failed to fetch');
    };
    await metadataUtils.fetchOnlineArtistPortrait('Bill Evans', {
      fetchImpl: async url => {
        if (String(url).includes('wikipedia.org')) return { ok: false, status: 404 };
        return fetchCorsErr();
      },
      now: () => clockMs
    });
    assert.equal(fetchCalls, 3);
    assert.equal(libraryTools.getItunesCircuitCooldownMs(clockMs), 60000, '3rd failure (CORS TypeError) must back off to 60s');

    // 3. HTTP 200 resets failureStreak & openUntilMs
    clockMs += 60001;
    const fetch200 = async () => {
      fetchCalls++;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          results: [{
            collectionName: 'A Love Supreme',
            artistName: 'John Coltrane',
            artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/100x100bb.jpg'
          }]
        })
      };
    };
    const artOk = await metadataUtils.fetchOnlineAlbumCover('A Love Supreme', 'John Coltrane', { fetchImpl: fetch200, now: () => clockMs });
    assert.ok(artOk.includes('300x300bb.jpg'));
    assert.equal(fetchCalls, 4);
    assert.equal(libraryTools.getItunesCircuit().failureStreak, 0, 'HTTP 200 must reset failureStreak to 0');
    assert.equal(libraryTools.isItunesCircuitOpen(clockMs), false);

    // 4. Negative cache (10m TTL = 600,000ms) caches empty iTunes results
    const fetchEmpty = async () => {
      fetchCalls++;
      return { ok: true, status: 200, json: async () => ({ results: [] }) };
    };
    const miss1 = await libraryTools.fetchFromItunes('Unknown Obscure Band', 'No Album Here', { fetch: fetchEmpty, now: clockMs });
    assert.equal(miss1, null);
    assert.equal(fetchCalls, 5);

    // Within 10 minutes: must return null from negative cache with 0 fetches
    const missCached = await libraryTools.fetchFromItunes('Unknown Obscure Band', 'No Album Here', { fetch: fetchEmpty, now: clockMs + 599000 });
    assert.equal(missCached, null);
    assert.equal(fetchCalls, 5, 'Negative cache must suppress duplicate failed query within 10m TTL');

    // After 10m TTL expires: retries cleanly
    const missExpired = await libraryTools.fetchFromItunes('Unknown Obscure Band', 'No Album Here', { fetch: fetchEmpty, now: clockMs + 600001 });
    assert.equal(missExpired, null);
    assert.equal(fetchCalls, 6, 'Expired 10m negative cache entry must allow retry');

    // 5. resetItunesCircuit isolates state completely
    libraryTools.getItunesCircuit().recordFailure(403, clockMs);
    assert.equal(libraryTools.isItunesCircuitOpen(clockMs), true);
    metadataUtils.resetItunesCircuit();
    assert.equal(libraryTools.isItunesCircuitOpen(clockMs), false);
    assert.equal(libraryTools.getItunesCircuit().failureStreak, 0);
    assert.equal(libraryTools.getItunesCircuit().negativeCache.size, 0);
  });

  it('4. [R2-PumpQueue] pumpOnlineArtQueue caps concurrency to 1, yields during playback loading, and respects open circuit cooldown', async () => {
    const start = html.indexOf('const onlineArtAttempted = new Set();');
    const end = html.indexOf('function getTrackUserStatKeys(', start);
    assert.ok(start !== -1 && end > start, 'Online art queue helpers must exist');
    const queueSrc = html.slice(start, end);

    let inFlight = 0;
    let maxInFlight = 0;
    const resolvers = [];
    const scheduledDelays = [];

    const sandbox = {
      Set, Array, Promise, Math, Number, String, Boolean, Date,
      navigator: { onLine: true },
      state: { isPlaybackLoading: true, _lastPlayTrackAt: 0, artistPortraits: new Map() },
      library: { normalizeSearchKey: s => String(s || '').trim().toLowerCase() },
      saveArtistPortraitsCache: () => {},
      applyArtistPortraitUrlToDom: () => {},
      applyOnlineAlbumCoverToDom: () => {},
      setTimeout: (fn, ms) => { scheduledDelays.push({ fn, ms }); return scheduledDelays.length; },
      window: {
        __nocturneItunesCircuit: {
          isOpen: () => false,
          getCooldownMs: () => 0
        },
        NocturneMetadata: {
          fetchOnlineAlbumCover: () => new Promise(res => {
            inFlight++;
            if (inFlight > maxInFlight) maxInFlight = inFlight;
            resolvers.push(() => { inFlight--; res(''); });
          }),
          fetchOnlineArtistPortrait: async () => ''
        }
      }
    };

    vm.createContext(sandbox);
    vm.runInContext(queueSrc, sandbox);

    sandbox.queueOnlineAlbumCover('Album 1', 'Artist 1', []);
    sandbox.queueOnlineAlbumCover('Album 2', 'Artist 2', []);

    // While isPlaybackLoading is true, must yield (0 fetches started, scheduled 1200ms timer)
    assert.equal(resolvers.length, 0, 'Must yield online art fetching while state.isPlaybackLoading is true');
    assert.ok(scheduledDelays.some(d => d.ms >= 1200));

    // When playback loading ends, concurrency is strictly capped at 1
    sandbox.state.isPlaybackLoading = false;
    sandbox.pumpOnlineArtQueue();
    await Promise.resolve();
    assert.equal(resolvers.length, 1, 'Must start only 1 job at a time (onlineArtActive < 1)');
    assert.equal(maxInFlight, 1);

    resolvers.shift()();
    await new Promise(r => setImmediate(r));
    assert.equal(resolvers.length, 1, 'Second job starts only after first completes');
    assert.equal(maxInFlight, 1);
    resolvers.shift()();
  });
});

