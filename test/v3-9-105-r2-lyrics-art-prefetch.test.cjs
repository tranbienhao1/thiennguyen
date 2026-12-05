'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const mainJava = fs.readFileSync(
  path.join(ROOT, 'android', 'app', 'src', 'main', 'java', 'com', 'nocturne', 'audiophile', 'MainActivity.java'),
  'utf8'
);
const library = require(path.join(ROOT, 'library-utils.js'));
const lyricsUtils = require(path.join(ROOT, 'lyrics-utils.js'));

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

function makeMockStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
    has(k) { return store.has(k); },
    dump() { return Object.fromEntries(store.entries()); }
  };
}

describe('v3.9.105 R2 — Multi-Format .lrc/Embedded Lyrics, Album Art Cache-Busting & Offline Slice Prefetch', () => {
  it('1. [R2-LyricsUtils] parseLrc(lrc, { applyOffset: true }) handles UTF-8 BOM, CR-only lines, [offset:+/-ms] shift & sort, and repeated metadata tags without regex lastIndex drift', () => {
    const crOnlyWithBom = [
      '\uFEFF[ti:Nocturne Song]',
      '[ar:Test Artist]',
      '[al:Test Album]',
      '[offset:+500]',
      '[00:01.00]First line',
      '[00:03.00]Second line'
    ].join('\r');

    const parsedPlus = lyricsUtils.parseLrc(crOnlyWithBom, { applyOffset: true });
    assert.equal(parsedPlus._offsetApplied, true);
    assert.equal(parsedPlus.metadata.title, 'Nocturne Song');
    assert.equal(parsedPlus.metadata.artist, 'Test Artist');
    assert.equal(parsedPlus.metadata.album, 'Test Album');
    assert.equal(parsedPlus.metadata.offset, 500);
    assert.equal(parsedPlus.lines.length, 2);
    assert.equal(parsedPlus.lines[0].text, 'First line');
    assert.equal(parsedPlus.lines[0].start_ms, 1500);
    assert.equal(parsedPlus.lines[1].start_ms, 3500);

    // Negative offset clamping & sorting + interleaved metadata tags verifying non-global lineTagTestRegex
    const negLrc = [
      '\uFEFF[ti:Negative Shift]',
      '[ar:Artist B]',
      '[offset:-500]',
      '[00:00.20]Clamped line',
      '[al:Album B]',
      '[00:02.00]Shifted line'
    ].join('\r');
    const parsedNeg = lyricsUtils.parseLrc(negLrc, { applyOffset: true });
    assert.equal(parsedNeg._offsetApplied, true);
    assert.equal(parsedNeg.metadata.title, 'Negative Shift');
    assert.equal(parsedNeg.metadata.artist, 'Artist B');
    assert.equal(parsedNeg.metadata.album, 'Album B');
    assert.equal(parsedNeg.metadata.offset, -500);
    assert.equal(parsedNeg.lines[0].start_ms, 0, 'Negative shift below 0 must clamp to 0');
    assert.equal(parsedNeg.lines[1].start_ms, 1500);

    // Without applyOffset: lines keep original timestamps and _offsetApplied is absent
    const parsedRaw = lyricsUtils.parseLrc(crOnlyWithBom);
    assert.equal(parsedRaw._offsetApplied, undefined);
    assert.equal(parsedRaw.lines[0].start_ms, 1000);
  });

  it('2. [R2-LibraryPrefetch] computePrefetchBackoffDelayMs & shouldYieldBackgroundPrefetch enforce bounded backoff and all 5 yield priorities', () => {
    // Exponential backoff capped at 12000ms + jitter (<400ms)
    const d0 = library.computePrefetchBackoffDelayMs(0, 0, () => 0);
    const d1 = library.computePrefetchBackoffDelayMs(1, 0, () => 0.5);
    const d4 = library.computePrefetchBackoffDelayMs(4, 0, () => 0.99);
    const d99 = library.computePrefetchBackoffDelayMs(99, 0, () => 0);
    assert.equal(d0, 800);
    assert.equal(d1, 1600 + 200);
    assert.equal(d4, 12000 + Math.floor(0.99 * 400));
    assert.equal(d99, 12000, 'Exponential backoff must clamp attempt <= 4 (12000ms base)');

    // Retry-After capped at 15000ms + jitter (<350ms)
    const raSmall = library.computePrefetchBackoffDelayMs(0, 2500, () => 0);
    const raLarge = library.computePrefetchBackoffDelayMs(0, 90000, () => 0.5);
    assert.equal(raSmall, 2500);
    assert.equal(raLarge, 15000 + 175);

    // Yield conditions in priority order
    assert.deepEqual(library.shouldYieldBackgroundPrefetch({ isOffline: true, isHidden: true }), { yield: true, reason: 'offline' });
    assert.deepEqual(library.shouldYieldBackgroundPrefetch({ isHidden: true, isPlaybackLoading: true }), { yield: true, reason: 'hidden' });
    assert.deepEqual(library.shouldYieldBackgroundPrefetch({ isPlaybackLoading: true, isUserScrolling: true }), { yield: true, reason: 'playback_loading' });
    assert.deepEqual(library.shouldYieldBackgroundPrefetch({ isUserScrolling: true }), { yield: true, reason: 'ui_scroll' });
    assert.deepEqual(library.shouldYieldBackgroundPrefetch({ pendingBackgroundRender: true }), { yield: true, reason: 'ui_scroll' });
    assert.deepEqual(
      library.shouldYieldBackgroundPrefetch({ nowMs: 10500, lastSearchInputAt: 10000 }),
      { yield: true, reason: 'search_active' }
    );
    assert.deepEqual(
      library.shouldYieldBackgroundPrefetch({ nowMs: 12000, lastSearchInputAt: 10000 }),
      { yield: false, reason: '' }
    );
  });

  it('3. [R2-AlbumArt] syncAlbumCoversImmediate(..., { force: true }) replaces /local-cover?...&v=1 -> &v=2 across album siblings and revokes orphaned blob covers', () => {
    const fnSrc = extractFn(html, 'function syncAlbumCoversImmediate(cover, track)');
    const released = [];
    let cacheSaved = 0;

    const t1 = {
      id: 't1',
      album: 'Nocturne Album',
      albumArtist: 'Artist X',
      cover: '/local-cover?path=a.flac&v=1',
      hasEmbeddedCover: false
    };
    const t2 = {
      id: 't2',
      album: 'Nocturne Album',
      albumArtist: 'Artist X',
      cover: 'blob:http://localhost/old-sibling-cover',
      hasEmbeddedCover: false
    };
    const t3Embedded = {
      id: 't3',
      album: 'Nocturne Album',
      albumArtist: 'Artist X',
      cover: 'blob:http://localhost/embedded-cover',
      hasEmbeddedCover: true
    };
    const albumKey = library.buildAlbumKey(t1);
    const stateObj = {
      fiioDapMode: false,
      albumCovers: new Map([[albumKey, '/local-cover?path=a.flac&v=1']]),
      tracks: [t1, t2, t3Embedded]
    };

    const sandbox = {
      library,
      state: stateObj,
      IS_LEGACY_ANDROID: false,
      window: {},
      saveAlbumCoversCache: () => { cacheSaved += 1; },
      releaseOrphanedCoverBlobUrl: (oldUrl, newUrl) => released.push({ oldUrl, newUrl }),
      Map, String, Array, Boolean
    };
    vm.runInNewContext(fnSrc, sandbox);

    // Version-busted /local-cover replacement even without force
    sandbox.syncAlbumCoversImmediate('/local-cover?path=a.flac&v=2', t1);
    assert.equal(stateObj.albumCovers.get(albumKey), '/local-cover?path=a.flac&v=2');
    assert.equal(t1.cover, '/local-cover?path=a.flac&v=2');
    assert.ok(cacheSaved >= 1);

    // Force update propagates to non-embedded sibling t2 (and revokes blob:) while preserving t3Embedded
    sandbox.syncAlbumCoversImmediate('/local-cover?path=a.flac&v=3', t1, { force: true });
    assert.equal(stateObj.albumCovers.get(albumKey), '/local-cover?path=a.flac&v=3');
    assert.equal(t2.cover, '/local-cover?path=a.flac&v=3', 'Non-embedded sibling must update under { force: true }');
    assert.equal(t3Embedded.cover, 'blob:http://localhost/embedded-cover', 'Embedded sibling cover must not be overwritten');
    assert.ok(released.some(r => r.oldUrl === 'blob:http://localhost/old-sibling-cover'), 'Orphaned sibling blob URL must be released');
  });

  it('4. [R2-Invalidate] invalidateCloudTrackContent purges cover/thumbnail/IDB/localStorage lyrics for non-manual/non-cloud-sidecar tracks while preserving manual/cloud-sidecar', () => {
    const fnSrc = extractFn(html, 'function invalidateCloudTrackContent(track)');
    const deletedSlices = [];
    const deletedIdb = [];
    const deletedVault = [];
    const releasedBlobs = [];
    let cacheSaved = 0;

    const storage = makeMockStorage({
      'nocturne-lyrics-vault-g1': '{"lrcText":"stale"}',
      'nocturne-lyrics-g1': '[00:01.00]stale',
      'nocturne-lyrics-vault-g2': '{"lrcText":"manual"}',
      'nocturne-lyrics-g2': '[00:01.00]manual'
    });

    const t1 = {
      id: 'g1',
      source: 'google',
      cloudId: 'cloud-g1',
      album: 'Cloud Album',
      albumArtist: 'Cloud Artist',
      cover: 'blob:http://localhost/cloud-cover-1',
      thumbnailUrl: 'https://lh3.googleusercontent.com/thumb1',
      hasEmbeddedCover: true,
      firstSliceCached: true,
      metadataLoaded: true,
      audioFingerprint: '64k_fp_g1',
      lyricsText: '[00:01.00]stale',
      lyricsSource: 'lrclib',
      lyricsVaultEntry: { key: 'vault-g1', source: 'lrclib' }
    };
    const tManual = {
      id: 'g2',
      source: 'onedrive',
      cloudId: 'cloud-g2',
      album: 'Other Album',
      albumArtist: 'Other Artist',
      cover: 'https://example.com/c2.jpg',
      lyricsText: '[00:01.00]manual',
      lyricsSource: 'manual',
      lyricsVaultEntry: { key: 'vault-g2', source: 'manual' }
    };

    const ak1 = library.buildAlbumKey(t1);
    const stateObj = {
      albumCovers: new Map([[ak1, 'blob:http://localhost/cloud-cover-1']]),
      tracks: [t1, tManual]
    };

    const sandbox = {
      library,
      state: stateObj,
      localStorage: storage,
      deleteCachedFirstSlice: tr => deletedSlices.push(tr.id),
      sliceCacheTransaction: () => ({ delete: () => {} }),
      saveAlbumCoversCache: () => { cacheSaved += 1; },
      releaseOrphanedCoverBlobUrl: (u, rep) => releasedBlobs.push({ u, rep }),
      releaseUnusedCloudUrl: () => {},
      idbDelete: (store, key) => { deletedIdb.push({ store, key }); return Promise.resolve(); },
      window: {
        LrclibClient: {
          openLyricsVault: () => Promise.resolve({
            objectStoreNames: { contains: n => n === 'lyrics' },
            transaction: () => ({ objectStore: () => ({ delete: k => deletedVault.push(k) }) })
          })
        }
      },
      Promise, Array, Boolean, String
    };
    vm.runInNewContext(fnSrc, sandbox);

    const ok1 = sandbox.invalidateCloudTrackContent(t1);
    assert.equal(ok1, true);
    assert.equal(t1.cover, '');
    assert.equal('thumbnailUrl' in t1, false);
    assert.equal(t1._coverInvalidated, true);
    assert.equal(stateObj.albumCovers.has(ak1), false);
    assert.ok(cacheSaved >= 1);
    assert.equal(t1.lyricsText, '');
    assert.equal(t1.lyricsSource, '');
    assert.equal(t1.lyricsVaultEntry, null);
    assert.equal(storage.has('nocturne-lyrics-vault-g1'), false);
    assert.equal(storage.has('nocturne-lyrics-g1'), false);
    assert.deepEqual(deletedSlices, ['g1']);
    assert.ok(deletedIdb.some(d => d.key === '64k_fp_g1'));
    assert.ok(deletedIdb.some(d => d.key === 'g1'));
    assert.ok(deletedIdb.some(d => d.key === 'cloud-g1'));
    assert.ok(releasedBlobs.some(r => r.u === 'blob:http://localhost/cloud-cover-1'));

    // Manual lyrics must be preserved while cover & OneDrive downloadUrl reset
    const ok2 = sandbox.invalidateCloudTrackContent(tManual);
    assert.equal(ok2, true);
    assert.equal(tManual.lyricsText, '[00:01.00]manual');
    assert.equal(tManual.lyricsSource, 'manual');
    assert.equal(storage.has('nocturne-lyrics-g2'), true);
    assert.equal(tManual.downloadUrl, '');
  });

  it('5. [R2-OfflinePrefetch] Offline < 2MB cached slice acceptance, retryPendingStandbySliceUpgrade, pause/resume prefetch & MainActivity.java SAF/embedded lyrics', () => {
    // 1. Offline < 2MB cached slice acceptance check in index.html
    const sliceCheckIdx = html.indexOf('const cachedSliceTooSmall = Boolean(');
    assert.ok(sliceCheckIdx !== -1, 'cachedSliceTooSmall check must exist');
    const sliceWindow = html.slice(sliceCheckIdx - 120, sliceCheckIdx + 260);
    assert.ok(
      sliceWindow.includes('isOfflineNow') &&
      sliceWindow.includes('!isOfflineNow && isLargeLossless && cachedSlice') &&
      sliceWindow.includes('2 * 1024 * 1024'),
      'Offline mode must allow < 2MB cached first slices to play without rejecting as too small'
    );

    // 2. retryPendingStandbySliceUpgrade behavioral VM test
    const retryFnSrc = extractFn(html, 'async function retryPendingStandbySliceUpgrade()');
    const upgradeCalls = [];
    const sbTrack = {
      id: 'sb1',
      source: 'google',
      firstSlicePlayback: true,
      fullAudioUrl: null,
      fullAudioPromise: null,
      _retryingStandbySliceUpgrade: false,
      _standbySliceRetryTimer: 99,
      _pendingSliceUpgrade: {
        sliceUrl: 'blob:http://127.0.0.1/slice-1',
        url: 'https://www.googleapis.com/drive/v3/files/abc?alt=media',
        options: { headers: { Authorization: 'Bearer old' } },
        attempts: 1,
        provider: 'Google Drive'
      }
    };
    const sbSandbox = {
      navigator: { onLine: true },
      document: { hidden: false },
      location: { href: 'http://127.0.0.1/index.html' },
      URL,
      clearTimeout: () => {},
      setTimeout: () => 1,
      ensureGoogleToken: async () => 'fresh-tok',
      standbyAudio: { error: null, src: 'blob:http://127.0.0.1/slice-1' },
      state: { preloadTrackId: 'sb1', currentId: 'cur0', tracks: [sbTrack] },
      upgradeSliceToFullAudio: async (tr, sliceUrl, url, opts, prov) => {
        upgradeCalls.push({ id: tr.id, sliceUrl, url, auth: opts.headers.Authorization, retryCount: opts._upgradeRetryCount, prov });
      },
      String, Number, Boolean, Object, Array
    };
    vm.runInNewContext(retryFnSrc, sbSandbox);
    return sbSandbox.retryPendingStandbySliceUpgrade().then(ret => {
      assert.equal(ret, true);
      assert.equal(upgradeCalls.length, 1);
      assert.equal(upgradeCalls[0].auth, 'Bearer fresh-tok');
      assert.equal(upgradeCalls[0].retryCount, 2);

      // 3. pauseOfflineQueuePrefetch / resumeOfflineQueuePrefetch / prefetchQueueFirstSlices & #search _lastSearchInputAt
      const pauseFnSrc = extractFn(html, 'function pauseOfflineQueuePrefetch(reason)');
      const resumeFnSrc = extractFn(html, 'function resumeOfflineQueuePrefetch()');
      assert.ok(pauseFnSrc.includes('_offlineSlicePrefetchState.abortController') && pauseFnSrc.includes('pausedReason'));
      assert.ok(resumeFnSrc.includes('prefetchQueueFirstSlices') && resumeFnSrc.includes('fromResume: true'));
      assert.ok(html.includes('state._lastSearchInputAt = Date.now()'));
      assert.ok(html.includes('schedule-prefetch-queue-btn') && html.includes('prefetch-queue-status'));

      // 4. MainActivity.java SAF + FLAC/ID3v2/MP4 embedded lyrics extraction
      const readLocalLyricsSlice = extractFn(mainJava, 'public String readLocalLyrics(');
      assert.ok(readLocalLyricsSlice.includes('resolveSafAudioDisplayName'), 'readLocalLyrics must resolve SAF display name');
      assert.ok(readLocalLyricsSlice.includes('findSafSiblingLyricsUri'), 'readLocalLyrics must search SAF sibling .lrc/.lyricsfile/.txt');
      assert.ok(readLocalLyricsSlice.includes('extractFlacVorbisLyricsFromStream'), 'readLocalLyrics must extract FLAC Vorbis lyrics from SAF InputStream');
      assert.ok(readLocalLyricsSlice.includes('extractMp4LyricsFromChannel'), 'readLocalLyrics must extract MP4 ©lyr atom');
      assert.ok(readLocalLyricsSlice.includes('extractId3v2LyricsFromChannel') && readLocalLyricsSlice.includes('extractId3v2LyricsFromStream'), 'readLocalLyrics must extract ID3v2 SYLT/USLT from FileChannel & InputStream');
      assert.ok(mainJava.includes('parseId3SyltFrame') && mainJava.includes('parseId3UsltFrame'), 'MainActivity.java must parse both SYLT and USLT frames');
    });
  });
});
