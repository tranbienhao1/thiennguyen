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
const svcJava = fs.readFileSync(
  path.join(ROOT, 'android', 'app', 'src', 'main', 'java', 'com', 'nocturne', 'audiophile', 'NocturnePlaybackService.java'),
  'utf8'
);
const library = require(path.join(ROOT, 'library-utils.js'));

function extractBetween(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s !== -1, `Missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.ok(e > s, `Missing end marker: ${endMarker}`);
  return src.slice(s, e);
}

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

describe('v3.9.105 P0-1..P0-6 — Play/Pause Matrix Across API 26–35+ & Chromium 74 ES2019', () => {
  it('1. [P0-1] Document capture ghost guard + attachReliableTransportTap registration order + pointerdown >=1200ms clears _touchTapGhostPending & _playPauseGhostPending + all 4 play buttons + rapid programmatic btn.click()', () => {
    const suppressFnSrc = extractFn(html, 'function shouldSuppressTrustedPlayPauseGhostClick(el, ev)');
    const docCaptureSlice = extractBetween(
      html,
      'function resolveEventElement(node) {',
      "      if (e.isTrusted && lastFastTapEl) {"
    );
    const tapFnSrc = extractBetween(html, 'function attachReliableTransportTap(el) {', "['play-button', 'room-play'");

    // Registration order check: attachReliableTransportTap must be bound BEFORE #play-button, #room-play, #mini-play, #fullscreen-play-btn click handlers
    const bindIdx = html.indexOf("['play-button', 'room-play', 'mini-play', 'fullscreen-play-btn'");
    const playClickIdx = html.indexOf("$('play-button').addEventListener('click',");
    const roomClickIdx = html.indexOf("$('room-play').addEventListener('click',");
    const miniClickIdx = html.indexOf("if (miniPlay) miniPlay.addEventListener('click',");
    const fsClickIdx = html.indexOf("if (fsPlayBtn) {\n      fsPlayBtn.addEventListener('click',");
    assert.ok(
      bindIdx !== -1 &&
      bindIdx < playClickIdx &&
      bindIdx < roomClickIdx &&
      bindIdx < miniClickIdx &&
      bindIdx < fsClickIdx,
      'attachReliableTransportTap must execute before all 4 play button click handlers'
    );

    // Every play button handler must invoke shouldSuppressTrustedPlayPauseGhostClick
    assert.ok(html.slice(playClickIdx, playClickIdx + 360).includes("shouldSuppressTrustedPlayPauseGhostClick($('play-button')"));
    assert.ok(html.slice(roomClickIdx, roomClickIdx + 260).includes("shouldSuppressTrustedPlayPauseGhostClick($('room-play')"));
    assert.ok(html.slice(miniClickIdx, miniClickIdx + 260).includes('shouldSuppressTrustedPlayPauseGhostClick(miniPlay'));
    assert.ok(html.slice(fsClickIdx, fsClickIdx + 320).includes('shouldSuppressTrustedPlayPauseGhostClick(fsPlayBtn'));

    // Behavioral VM simulation of document capture + attachReliableTransportTap + shouldSuppressTrustedPlayPauseGhostClick
    let nowMs = 10000;
    const docListeners = { capture: {}, bubble: {} };
    const mockDocument = {
      addEventListener(type, fn, opts) {
        const useCapture = opts === true || Boolean(opts && opts.capture);
        const bucket = useCapture ? docListeners.capture : docListeners.bubble;
        (bucket[type] = bucket[type] || []).push(fn);
      }
    };
    const stateObj = { _playPauseGhostPending: false, _lastPlayPauseTouchExecAt: 0 };

    const makeBtn = id => {
      const cap = {};
      const bub = {};
      let handlerRunCount = 0;
      const btn = {
        id,
        nodeType: 1,
        disabled: false,
        _handlerRuns: () => handlerRunCount,
        closest: sel => (sel.includes('#' + id) ? btn : null),
        contains: other => other === btn,
        addEventListener(type, fn, opts) {
          const bucket = opts === true ? cap : bub;
          (bucket[type] = bucket[type] || []).push(fn);
        },
        dispatchEvent(ev) {
          let stopped = false;
          let immediateStopped = false;
          const wrapped = Object.assign({
            target: btn,
            preventDefault() {},
            stopPropagation() { stopped = true; },
            stopImmediatePropagation() { immediateStopped = true; stopped = true; }
          }, ev);
          // 1. Document capture
          if (ev.type === 'click') {
            for (const fn of (docListeners.capture.click || [])) {
              fn(wrapped);
              if (immediateStopped) return;
            }
          }
          // 2. Target capture
          for (const fn of (cap[ev.type] || [])) {
            fn(wrapped);
            if (immediateStopped) return;
          }
          // 3. Target bubble
          for (const fn of (bub[ev.type] || [])) {
            fn(wrapped);
            if (immediateStopped) return;
          }
        },
        click() {
          // Programmatic click has isTrusted === false
          btn.dispatchEvent({ type: 'click', isTrusted: false });
        }
      };
      return {
        btn,
        attachHandler() {
          btn.addEventListener('click', ev => {
            if (sandbox.shouldSuppressTrustedPlayPauseGhostClick(btn, ev)) return;
            handlerRunCount += 1;
          });
        },
        getRuns: () => handlerRunCount
      };
    };

    const sandbox = {
      document: mockDocument,
      state: stateObj,
      Date: { now: () => nowMs },
      Math, Boolean, String, Object
    };
    vm.runInNewContext(
      `${suppressFnSrc}\n${docCaptureSlice}\n});\n${tapFnSrc}`,
      sandbox
    );

    const playBtn = makeBtn('play-button');
    const roomBtn = makeBtn('room-play');
    const miniBtn = makeBtn('mini-play');
    const fsBtn = makeBtn('fullscreen-play-btn');

    [playBtn, roomBtn, miniBtn, fsBtn].forEach(w => {
      sandbox.attachReliableTransportTap(w.btn);
      w.attachHandler();
    });

    // A. Touch tap on #play-button -> 1 handler run + arms both _touchTapGhostPending & state._playPauseGhostPending
    playBtn.btn.dispatchEvent({ type: 'touchstart', touches: [{ clientX: 20, clientY: 20 }] });
    playBtn.btn.dispatchEvent({ type: 'touchend', cancelable: true, changedTouches: [{ clientX: 20, clientY: 20 }] });
    assert.equal(playBtn.getRuns(), 1);
    assert.equal(playBtn.btn._touchTapGhostPending, true);
    assert.equal(stateObj._playPauseGhostPending, true);

    // B. Delayed trusted ghost click on #room-play at +350ms (cross-button ghost!) must be swallowed by document capture
    nowMs = 10350;
    roomBtn.btn.dispatchEvent({ type: 'click', isTrusted: true });
    assert.equal(roomBtn.getRuns(), 0, 'Cross-button trusted ghost click on #room-play must be suppressed');
    assert.equal(stateObj._playPauseGhostPending, false);

    // C. Re-tap #mini-play and verify pointerdown < 1200ms does NOT clear _playPauseGhostPending, while >= 1200ms clears BOTH
    nowMs = 12000;
    miniBtn.btn.dispatchEvent({ type: 'touchstart', touches: [{ clientX: 10, clientY: 10 }] });
    miniBtn.btn.dispatchEvent({ type: 'touchend', cancelable: true, changedTouches: [{ clientX: 10, clientY: 10 }] });
    assert.equal(miniBtn.getRuns(), 1);
    assert.equal(miniBtn.btn._touchTapGhostPending, true);
    assert.equal(stateObj._playPauseGhostPending, true);

    nowMs = 12500; // 500ms (< 1200ms) compatibility mouse pointerdown
    miniBtn.btn.dispatchEvent({ type: 'pointerdown', pointerType: 'mouse' });
    assert.equal(miniBtn.btn._touchTapGhostPending, true, 'pointerdown < 1200ms must preserve _touchTapGhostPending');
    assert.equal(stateObj._playPauseGhostPending, true, 'pointerdown < 1200ms must preserve _playPauseGhostPending');

    nowMs = 13250; // 1250ms (>= 1200ms) real mouse pointerdown
    miniBtn.btn.dispatchEvent({ type: 'pointerdown', pointerType: 'mouse' });
    assert.equal(miniBtn.btn._touchTapGhostPending, false, 'pointerdown >= 1200ms must clear _touchTapGhostPending');
    assert.equal(stateObj._playPauseGhostPending, false, 'pointerdown >= 1200ms must clear state._playPauseGhostPending');

    // Real mouse click after >= 1200ms succeeds
    miniBtn.btn.dispatchEvent({ type: 'click', isTrusted: true });
    assert.equal(miniBtn.getRuns(), 2);

    // D. Tap #fullscreen-play-btn, then immediate ghost click at +200ms on #fullscreen-play-btn is swallowed
    nowMs = 15000;
    fsBtn.btn.dispatchEvent({ type: 'touchstart', touches: [{ clientX: 5, clientY: 5 }] });
    fsBtn.btn.dispatchEvent({ type: 'touchend', cancelable: true, changedTouches: [{ clientX: 5, clientY: 5 }] });
    assert.equal(fsBtn.getRuns(), 1);
    nowMs = 15200;
    fsBtn.btn.dispatchEvent({ type: 'click', isTrusted: true });
    assert.equal(fsBtn.getRuns(), 1, 'Delayed trusted ghost click on #fullscreen-play-btn must be swallowed');

    // E. Rapid programmatic btn.click(); btn.click() on #play-button (isTrusted === false) never suppressed
    const beforeProg = playBtn.getRuns();
    playBtn.btn.click();
    playBtn.btn.click();
    assert.equal(playBtn.getRuns(), beforeProg + 2, 'Rapid programmatic btn.click(); btn.click() must always execute');
  });

  it('2. [P0-2] Single MediaSession on Android Native host (isAndroidNativeHost) clears & disables WebView navigator.mediaSession while Web/PWA keeps full metadata, playbackState & positionState', () => {
    const msInitSlice = extractBetween(
      html,
      '    const isAndroidNativeMsHost = Boolean(',
      "    if ('mediaSession' in navigator && !isAndroidNativeMsHost) {"
    );
    const updateMsFnSrc = extractFn(html, 'function updateMediaSession(track)');
    const updatePosFnSrc = extractFn(html, 'function updatePositionState(force = false)');

    function runEnv(nativeHost) {
      const actionHandlersCleared = [];
      const setPositionCalls = [];
      const nativePosCalls = [];
      const mockMs = {
        metadata: { title: 'Stale' },
        playbackState: 'playing',
        setActionHandler(act, fn) { actionHandlersCleared.push({ act, fn }); },
        setPositionState(st) { setPositionCalls.push(st); }
      };
      const sandbox = {
        navigator: { mediaSession: mockMs },
        window: {
          location: { href: 'http://127.0.0.1/index.html' },
          isNativeAndroid: nativeHost,
          NocturneNative: nativeHost ? {
            isNativeAndroid: () => true,
            updateMediaSessionPosition: (pos, dur, playing) => nativePosCalls.push({ pos, dur, playing })
          } : null
        },
        MediaMetadata: function (data) { return data; },
        URL,
        library,
        audio: { paused: false, ended: false, currentTime: 12, duration: 180, playbackRate: 1 },
        state: {
          currentId: 't1',
          tracks: [{ id: 't1', title: 'Song One', artist: 'Artist A', album: 'Album A', duration: 180 }],
          isNativeBitPerfectPlaying: nativeHost,
          isNativeBitPerfectPaused: false,
          lastBitPerfectPositionSec: 12,
          activeDeck: null
        },
        lastPositionStateSecond: -1,
        getCurrentPlaybackDurationSeconds: () => 180,
        getCurrentPlaybackPositionSeconds: () => 12,
        console, Math, Number, Boolean, String
      };
      vm.runInNewContext(`${msInitSlice}\n${updateMsFnSrc}\n${updatePosFnSrc}`, sandbox);
      sandbox.updateMediaSession(sandbox.state.tracks[0]);
      sandbox.updatePositionState(true);
      return { mockMs, actionHandlersCleared, setPositionCalls, nativePosCalls };
    }

    const androidRes = runEnv(true);
    assert.equal(androidRes.mockMs.metadata, null, 'Android native host must clear navigator.mediaSession.metadata');
    assert.equal(androidRes.mockMs.playbackState, 'none', 'Android native host must force playbackState="none"');
    assert.equal(androidRes.actionHandlersCleared.length, 8, 'Android native host must null all 8 action handlers');
    assert.ok(androidRes.actionHandlersCleared.every(x => x.fn === null));
    assert.equal(androidRes.setPositionCalls.length, 0, 'Android native host must never call navigator.mediaSession.setPositionState');
    assert.ok(androidRes.nativePosCalls.length >= 1, 'Android native host must update native MediaSession position');

    const webRes = runEnv(false);
    assert.equal(webRes.mockMs.metadata.title, 'Song One', 'Web/PWA must populate MediaMetadata');
    assert.equal(webRes.mockMs.playbackState, 'playing', 'Web/PWA must set playbackState="playing"');
    assert.ok(webRes.setPositionCalls.length >= 1, 'Web/PWA must call navigator.mediaSession.setPositionState');
  });

  it('3. [P0-3] Zero AudioFocus self-stealing on Bit-Perfect -> Web Audio/DSD handoff + preserves v3-9-24 & v3-9-95 playTrack invariants', () => {
    const holdSlice = extractFn(mainJava, 'public void beginTrackTransitionHold(long durationMs, boolean needWifi)');
    const holdActiveSlice = extractFn(mainJava, 'public void beginTrackTransitionHoldIfRunActive(');
    const stopHandoffSlice = extractFn(mainJava, 'public void stopBitPerfectPlaybackForHandoff()');
    const updateNotifSlice = extractFn(mainJava, 'private void updateMediaNotificationInternal(String title, String artist, String album, boolean isPlaying, boolean preservePrepopulated)');

    assert.ok(holdSlice.includes('acquireWakeLock(needWifi)') && !holdSlice.includes('requestAudioFocus'), 'beginTrackTransitionHold must acquireWakeLock without requestAudioFocus');
    assert.ok(holdActiveSlice.includes('acquireWakeLock(needWifi)') && !holdActiveSlice.includes('requestAudioFocus'), 'beginTrackTransitionHoldIfRunActive must acquireWakeLock without requestAudioFocus');
    assert.ok(
      stopHandoffSlice.includes('beginTrackTransitionHold(') &&
      stopHandoffSlice.includes('mBitPerfectPlayer.stopForHandoff()') &&
      stopHandoffSlice.includes('abandonAudioFocus()'),
      'stopBitPerfectPlaybackForHandoff must arm hold, stopForHandoff, and abandonAudioFocus'
    );
    assert.ok(
      updateNotifSlice.includes('if (mBitPerfectPlayer != null && mBitPerfectPlayer.isPlaying()) {\n                requestAudioFocus();'),
      'updateMediaNotificationInternal must guard requestAudioFocus strictly behind mBitPerfectPlayer.isPlaying()'
    );
    assert.ok(mainJava.includes('@JavascriptInterface') && mainJava.includes('public void abandonAudioFocus()'));

    // Verify JS handoff & v3-9-24 / v3-9-95 compatibility inside playTrack
    const playTrackSlice = extractBetween(html, 'async function playTrack(trackId) {', 'async function playDsdTrack(');
    const loadBlockIdx = playTrackSlice.indexOf('if (track.load && !cachedCloudUrl)');
    assert.ok(loadBlockIdx !== -1);
    const loadWindow = playTrackSlice.slice(loadBlockIdx, loadBlockIdx + 950);
    const stopIdx = loadWindow.indexOf('stopBitPerfectPlayback()');
    const awaitLoadIdx = loadWindow.indexOf('await track.load()');
    assert.ok(stopIdx !== -1 && awaitLoadIdx !== -1 && stopIdx < awaitLoadIdx, 'playTrack must keep stopBitPerfectPlayback() before await track.load() inside 950-char window (v3-9-24)');
    assert.ok(loadWindow.includes('abandonAudioFocus') && loadWindow.includes('acquireWakeLock'), 'playTrack handoff must call acquireWakeLock + abandonAudioFocus');

    const bpResetMatches = playTrackSlice.match(/state\.bitPerfectLockedFormat = null;/g) || [];
    assert.ok(bpResetMatches.length >= 4, 'playTrack must preserve >= 4 state.bitPerfectLockedFormat = null; literals (v3-9-95)');
  });

  it('4. [P0-4] BitPerfectAudioPlayer.resume() checks !isActive() first, stamps timestamps before requestAudioFocus(), recovers dead AudioTrack (preserving v3-9-53 & v3-9-95), and guards pause state._bpAwaitingStart', () => {
    const resumeSlice = extractFn(mainJava, 'public void resume()');
    const isActiveIdx = resumeSlice.indexOf('if (!isActive())');
    const tsStartIdx = resumeSlice.indexOf('mLastBitPerfectStartOrResumeElapsedMs = nowResumeMs;');
    const tsTransportIdx = resumeSlice.indexOf('mLastPlayPauseTransportAtMs = nowResumeMs;');
    const reqAfIdx = resumeSlice.indexOf('requestAudioFocus();');
    assert.ok(
      isActiveIdx !== -1 &&
      isActiveIdx < tsStartIdx &&
      tsStartIdx < tsTransportIdx &&
      tsTransportIdx < reqAfIdx &&
      isActiveIdx < 80,
      'resume() must check if (!isActive()) at top, then stamp both elapsed timestamps before requestAudioFocus()'
    );

    const pauseBpSlice = extractFn(mainJava, 'public void pauseBitPerfectPlayback()');
    const resumeBpSlice = extractFn(mainJava, 'public void resumeBitPerfectPlayback()');
    assert.ok(pauseBpSlice.includes('mLastPlayPauseTransportAtMs = SystemClock.elapsedRealtime()'));
    assert.ok(resumeBpSlice.includes('mLastPlayPauseTransportAtMs = SystemClock.elapsedRealtime()'));

    const dppSlice = extractFn(mainJava, 'public void dispatchPlayPauseToWeb()');
    const dpSlice = extractFn(mainJava, 'public void dispatchPlayToWeb()');
    const dpaSlice = extractFn(mainJava, 'public void dispatchPauseToWeb()');
    [dppSlice, dpSlice, dpaSlice].forEach(fnSlice => {
      assert.ok(fnSlice.includes('mBitPerfectPlayer != null && mBitPerfectPlayer.isActive()'), 'Dispatch methods must check mBitPerfectPlayer.isActive()');
    });

    // Dead AudioTrack recovery + v3-9-53 + v3-9-95 exact invariants
    assert.ok(resumeSlice.includes('requestRouteRebuildFlags()') && resumeSlice.includes('IllegalStateException'));
    assert.ok(mainJava.includes('if (!mIsPaused && track.getPlayState() != AudioTrack.PLAYSTATE_PLAYING)'), 'Must preserve v3-9-53 exact substring');
    const routeIfMatches = mainJava.match(/if \(wasDisconnect \|\| oldDevId != newDevId \|\| \(wasConnect && isUsbTarget\)\)/g) || [];
    assert.equal(routeIfMatches.length, 2, 'Must preserve exact 2 route-switch if statements for v3-9-95');

    // index.html pause listener _bpAwaitingStart guard
    const attachDeckSlice = extractFn(html, 'function attachDeckEvents(element)');
    const pauseIdx = attachDeckSlice.indexOf("element.addEventListener('pause'");
    assert.ok(attachDeckSlice.slice(pauseIdx, pauseIdx + 260).includes('if (state._bpAwaitingStart) return;'));
  });

  it('5. [P0-5] Synthetic KeyEvent downTime <= 0L dedup, unified 450ms mLastPlayPauseTransportAtMs & NocturnePlaybackService Android 8–15 safety', () => {
    const dupSlice = extractFn(mainJava, 'public boolean isDuplicateMediaKeyEvent(@Nullable KeyEvent ke)');
    assert.ok(dupSlice.includes('synchronized (mMediaKeyDedupLock)'));
    assert.ok(dupSlice.includes('if (downTime <= 0L)'));
    assert.ok(dupSlice.includes('samePlayPauseGroup') && dupSlice.includes('< 450L') && dupSlice.includes('< 180L'));

    const handleKeySlice = extractFn(mainJava, 'public void handleMediaKey(int keyCode)');
    assert.ok(handleKeySlice.includes('mLastPlayPauseTransportAtMs') && handleKeySlice.includes('< 450L') && handleKeySlice.includes('mInMediaKeyTransportDispatch'));

    const notifRxSlice = extractBetween(mainJava, 'private final BroadcastReceiver mMediaNotificationReceiver', 'private boolean mIsBecomingNoisyRegistered');
    assert.ok(notifRxSlice.includes('mLastPlayPauseTransportAtMs = nowNotif;'));

    assert.ok(svcJava.includes('mOrphanMediaButtonStopRunnable') && svcJava.includes('10000L'));
    assert.ok(svcJava.includes('Build.VERSION.SDK_INT >= 29') && svcJava.includes('FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK'));
    assert.ok(svcJava.includes('Build.VERSION.SDK_INT >= 33') && svcJava.includes('KeyEvent.class'));
    assert.ok(svcJava.includes('if (intent == null)') && svcJava.includes('START_NOT_STICKY'));
  });

  it('6. [P0-6] .footer-center-controls z-index: 30 > left/right cols (z-20), type="button" on transport controls & touch-action: manipulation on all 4 play buttons', () => {
    assert.ok(html.includes('#player-footer .footer-center-controls{z-index:30;position:relative}'));
    assert.ok(html.includes('#player-footer .footer-player-row > .footer-center-controls { z-index: 30 !important; }'));
    assert.ok(html.includes('#play-button, #room-play, #mini-play, #fullscreen-play-btn { touch-action: manipulation !important; }'));

    const footerSlice = extractBetween(html, '<footer id="player-footer"', '</footer>');
    assert.ok(footerSlice.includes('footer-left-col') && footerSlice.includes('z-20'));
    assert.ok(footerSlice.includes('footer-center-controls') && footerSlice.includes('z-30'));
    assert.ok(footerSlice.includes('footer-right-tools') && footerSlice.includes('z-20'));

    ['shuffle-button', 'previous-button', 'play-button', 'next-button', 'repeat-button', 'mini-play', 'room-play', 'fullscreen-play-btn'].forEach(btnId => {
      const tagMatch = html.match(new RegExp(`<button[^>]*id="${btnId}"[^>]*>`));
      assert.ok(tagMatch, `Button #${btnId} must exist`);
      assert.ok(/type="button"/.test(tagMatch[0]), `Button #${btnId} must have type="button"`);
    });
  });
});
