'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const autoEqCueSrc = fs.readFileSync(path.join(ROOT, 'autoeq-cue.js'), 'utf8');
const mainJava = fs.readFileSync(
  path.join(ROOT, 'android', 'app', 'src', 'main', 'java', 'com', 'nocturne', 'audiophile', 'MainActivity.java'),
  'utf8'
);
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const gradle = fs.readFileSync(path.join(ROOT, 'android', 'app', 'build.gradle.kts'), 'utf8');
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

function extractBetween(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s !== -1, `Missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.ok(e > s, `Missing end marker: ${endMarker}`);
  return src.slice(s, e);
}

function makeAudioParam(initial = 0) {
  const calls = [];
  return {
    value: initial,
    calls,
    cancelScheduledValues(t) { calls.push({ op: 'cancel', t, valAtCall: this.value }); },
    setTargetAtTime(v, t, tc) { calls.push({ op: 'setTargetAtTime', v, t, tc, directBefore: this.value }); },
    setValueAtTime(v, t) { this.value = v; calls.push({ op: 'setValueAtTime', v, t }); }
  };
}

function makeMockNode(name) {
  const node = {
    name,
    connectedTo: [],
    disconnectedCount: 0,
    gain: makeAudioParam(1),
    frequency: makeAudioParam(1000),
    Q: makeAudioParam(1),
    pan: makeAudioParam(0),
    delayTime: makeAudioParam(0),
    type: 'peaking',
    connect(dest) { this.connectedTo.push(dest); return dest; },
    disconnect() { this.disconnectedCount += 1; this.connectedTo.length = 0; }
  };
  return node;
}

function makeMockStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
    dump() { return Object.fromEntries(store.entries()); }
  };
}

function makeMockEl(id, initialValue = '') {
  const classes = new Set();
  return {
    id,
    value: initialValue,
    checked: false,
    textContent: '',
    title: '',
    className: '',
    classList: {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      contains: c => classes.has(c)
    }
  };
}

function makeMockDomElement(tag = 'div') {
  const listeners = {};
  const children = [];
  const classes = new Set();
  let innerHtmlStr = '';
  const el = {
    tagName: tag.toUpperCase(),
    id: '',
    value: '',
    label: '',
    textContent: '',
    dataset: {},
    children,
    classList: {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      contains: c => classes.has(c)
    },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    dispatchEvent(ev) {
      (listeners[ev.type] || []).forEach(fn => fn(ev));
      return true;
    },
    appendChild(child) { children.push(child); return child; },
    querySelectorAll(sel) {
      if (sel === 'option') return children.filter(c => c.tagName === 'OPTION');
      return [];
    },
    querySelector(sel) {
      if (sel === 'button') {
        if (!el._buttonChild) {
          el._buttonChild = makeMockDomElement('button');
        }
        return el._buttonChild;
      }
      return null;
    },
    focus() {},
    set innerHTML(v) {
      innerHtmlStr = String(v);
      if (innerHtmlStr === '') children.length = 0;
    },
    get innerHTML() { return innerHtmlStr; },
    _listeners: listeners
  };
  return el;
}

describe('v3.9.105 R1 — AutoEQ Modal Dispatch, Crossfeed, Bit-Perfect Route/Volume & USB DAC Settle', () => {
  it('1. [R1-AutoEQ] autoeq-cue.js modal Apply dispatches #autoeq-select change, handles Chromium 74 createEvent fallback, and falls back to window.applyAutoEqProfile', () => {
    function runModalScenario({ throwModernEvent, hasSelect, rejectSelectValue }) {
      const selectEl = hasSelect ? makeMockDomElement('select') : null;
      const modalEl = makeMockDomElement('div');
      modalEl.classList.add('hidden');
      const modalBtnEl = makeMockDomElement('button');
      const modalCloseEl = makeMockDomElement('button');
      const modalSearchEl = makeMockDomElement('input');
      const modalListEl = makeMockDomElement('div');

      const elements = {
        'autoeq-modal': modalEl,
        'autoeq-modal-btn': modalBtnEl,
        'autoeq-modal-close': modalCloseEl,
        'autoeq-modal-search': modalSearchEl,
        'autoeq-modal-list': modalListEl
      };
      if (selectEl) {
        elements['autoeq-select'] = selectEl;
        const optValues = new Set(['none']);
        if (!rejectSelectValue) {
          // Accept any assigned option value when select is populated
          const origAppend = selectEl.appendChild.bind(selectEl);
          selectEl.appendChild = child => {
            if (child.tagName === 'OPTGROUP') {
              child.children.forEach(o => optValues.add(o.value));
            } else if (child.tagName === 'OPTION') {
              optValues.add(child.value);
            }
            return origAppend(child);
          };
          let currentVal = 'none';
          Object.defineProperty(selectEl, 'value', {
            get() { return currentVal; },
            set(v) { if (optValues.has(v)) currentVal = v; }
          });
        } else {
          Object.defineProperty(selectEl, 'value', {
            get() { return 'none'; },
            set() {}
          });
        }
      }

      const dispatchedEvents = [];
      const fallbackCalls = [];
      let createEventUsed = false;

      if (selectEl) {
        selectEl.addEventListener('change', ev => {
          dispatchedEvents.push({ type: ev.type, value: selectEl.value, bubbles: ev.bubbles });
        });
      }

      const mockDocument = {
        getElementById: id => elements[id] || null,
        createElement: tag => makeMockDomElement(tag),
        createEvent: type => {
          createEventUsed = true;
          const ev = { type, bubbles: false, cancelable: false, initEvent(t, b, c) { this.type = t; this.bubbles = b; this.cancelable = c; } };
          return ev;
        }
      };

      const mockState = { autoEqProfile: 'none' };
      const mockWindow = {
        state: mockState,
        NocturneLibrary: { AUTOEQ_PROFILES: {} },
        applyAutoEqProfile: (pid, st) => fallbackCalls.push({ pid, st })
      };

      const sandbox = {
        document: mockDocument,
        window: mockWindow,
        Event: throwModernEvent
          ? function () { throw new Error('Legacy Chromium 74 Event constructor failure'); }
          : function (type, opts) { this.type = type; this.bubbles = Boolean(opts && opts.bubbles); },
        Object, Array, Math, String, Number, Boolean, Set
      };
      sandbox.globalThis = sandbox;
      vm.runInNewContext(autoEqCueSrc, sandbox);
      const api = sandbox.window.NocturneAutoEqCue || sandbox.NocturneAutoEqCue;
      assert.ok(api && typeof api.initAutoEqCueUI === 'function', 'NocturneAutoEqCue.initAutoEqCueUI must exist');

      api.initAutoEqCueUI();
      modalBtnEl.dispatchEvent({ type: 'click' });
      assert.equal(modalEl.classList.contains('hidden'), false, 'Modal must open on button click');
      assert.ok(modalListEl.children.length >= 20, 'Modal list must render AutoEQ profiles');

      const firstItem = modalListEl.children[0];
      const applyBtn = firstItem.querySelector('button');
      applyBtn.dispatchEvent({ type: 'click' });
      assert.equal(modalEl.classList.contains('hidden'), true, 'Modal must close after applying profile');

      return { dispatchedEvents, fallbackCalls, createEventUsed, selectEl };
    }

    // Case A: Modern Event dispatch on #autoeq-select
    const resModern = runModalScenario({ throwModernEvent: false, hasSelect: true, rejectSelectValue: false });
    assert.equal(resModern.dispatchedEvents.length, 1);
    assert.equal(resModern.dispatchedEvents[0].type, 'change');
    assert.equal(resModern.dispatchedEvents[0].bubbles, true);
    assert.equal(resModern.fallbackCalls.length, 0);

    // Case B: Chromium 74 createEvent('Event') fallback
    const resLegacy = runModalScenario({ throwModernEvent: true, hasSelect: true, rejectSelectValue: false });
    assert.equal(resLegacy.createEventUsed, true, 'Must use document.createEvent fallback when new Event throws');
    assert.equal(resLegacy.dispatchedEvents.length, 1);
    assert.equal(resLegacy.dispatchedEvents[0].type, 'change');
    assert.equal(resLegacy.fallbackCalls.length, 0);

    // Case C: Missing/unmatched #autoeq-select falls back to window.applyAutoEqProfile
    const resFallback = runModalScenario({ throwModernEvent: false, hasSelect: false, rejectSelectValue: true });
    assert.equal(resFallback.fallbackCalls.length, 1);
    assert.ok(resFallback.fallbackCalls[0].pid && resFallback.fallbackCalls[0].st);

    const resReject = runModalScenario({ throwModernEvent: false, hasSelect: true, rejectSelectValue: true });
    assert.equal(resReject.fallbackCalls.length, 1, 'Rejected select value must fall back to window.applyAutoEqProfile');
  });

  it('2. [R1-BitPerfect] applyBitPerfectMode saves/restores 0 volume cleanly, forces unity 1.0, handles suspended AudioContext direct .value, stops native handoff + abandonAudioFocus, and preserves crossfeedNodes.output -> destination', () => {
    const fnSrc = extractFn(html, 'function applyBitPerfectMode(enabled)');
    const els = {
      'bitperfect-mode-toggle': makeMockEl('bitperfect-mode-toggle'),
      'bitperfect-mode-badge': makeMockEl('bitperfect-mode-badge'),
      'volume': makeMockEl('volume', '0'),
      'eq-enabled': makeMockEl('eq-enabled'),
      'eq-preamp': makeMockEl('eq-preamp', '-2')
    };
    els['eq-enabled'].checked = true;

    const gainHistory = [];
    const nativeCalls = [];
    let toneApplyCalls = 0;
    let rebuildCalls = 0;
    let replayGainCalls = 0;
    let playTrackCalls = [];
    const destNode = makeMockNode('destination');
    const crossfeedOut = makeMockNode('crossfeedOutput');
    const makeDeck = () => ({
      preamp: { gain: makeAudioParam(0.75) },
      direct: { gain: makeAudioParam(0) },
      replayGain: { gain: makeAudioParam(0.5) }
    });

    const sandbox = {
      $: id => els[id] || null,
      localStorage: makeMockStorage(),
      state: {
        bitPerfectEnabled: false,
        _bpSavedVolume: null,
        isNativeBitPerfectPlaying: false,
        isNativeBitPerfectPaused: false,
        lastBitPerfectPositionSec: 42.5,
        currentId: 't-bp',
        tracks: [{ id: 't-bp', title: 'Lossless Track' }],
        bands: [{ type: 'peaking', frequency: 1000, gain: 4, q: 1 }],
        phaseInvert: false,
        context: { state: 'suspended', destination: destNode, currentTime: 0 },
        crossfeedNodes: { output: crossfeedOut },
        toneNodes: { _routedToTone: true },
        deckA: makeDeck(),
        deckB: makeDeck()
      },
      audio: { src: '', paused: true, ended: false, currentTime: 0, pause() {} },
      window: {
        NocturneNative: {
          stopBitPerfectPlaybackForHandoff() { nativeCalls.push('stopForHandoff'); },
          stopBitPerfectPlayback() { nativeCalls.push('stop'); },
          abandonAudioFocus() { nativeCalls.push('abandonAudioFocus'); }
        }
      },
      setGain: v => {
        gainHistory.push(v);
        els['volume'].value = String(v);
      },
      applyToneControls: () => { toneApplyCalls += 1; },
      rebuildAudioRoutes: () => { rebuildCalls += 1; },
      applyReplayGain: t => { replayGainCalls += 1; },
      playTrack: id => { playTrackCalls.push(id); },
      isSilentUnlockSrc: () => false,
      isTrackRoutedToNativeBitPerfect: () => false,
      Number, Boolean, Math, String, Array
    };

    vm.runInNewContext(fnSrc, sandbox);

    // Enable Bit-Perfect while volume is explicitly 0
    sandbox.applyBitPerfectMode(true);
    assert.equal(sandbox.state.bitPerfectEnabled, true);
    assert.equal(sandbox.state._bpSavedVolume, 0, 'Must preserve saved volume 0 via Number.isFinite instead of falsy fallback');
    assert.equal(gainHistory[0], 100, 'Bit-Perfect ON must force unity setGain(100)');
    assert.equal(sandbox.state.deckA.preamp.gain.value, 0);
    assert.equal(sandbox.state.deckA.direct.gain.value, 1.0);
    assert.equal(sandbox.state.deckA.replayGain.gain.value, 1.0);
    assert.equal(sandbox.state.deckB.replayGain.gain.value, 1.0);

    // Simulate active native Bit-Perfect playback and disable Bit-Perfect
    sandbox.state.isNativeBitPerfectPlaying = true;
    sandbox.state.isNativeBitPerfectPaused = false;
    sandbox.applyBitPerfectMode(false);

    assert.equal(sandbox.state.bitPerfectEnabled, false);
    assert.equal(sandbox.state._bpSavedVolume, null);
    assert.equal(gainHistory[gainHistory.length - 1], 0, 'Bit-Perfect OFF must restore exact saved volume 0 (not 80)');
    assert.equal(sandbox.state.toneNodes._routedToTone, false);
    assert.equal(toneApplyCalls, 1);
    assert.ok(crossfeedOut.connectedTo.includes(destNode), 'crossfeedNodes.output must reconnect to state.context.destination on disable');
    assert.deepEqual(nativeCalls, ['stopForHandoff', 'abandonAudioFocus']);
    assert.deepEqual(playTrackCalls, ['t-bp']);
    assert.ok(rebuildCalls >= 2 && replayGainCalls >= 2);
  });

  it('3. [R1-SuspendedAudioContext] applyEq, applyAutoEqProfile, setStereoBalance, applyCrossfeedAmount, applyToneControls, applyReplayGain & rebuildDeckRoute update .value directly on suspended AudioContext and sanitize filters', () => {
    const applyEqSrc = extractFn(html, 'function applyEq()');
    const eqPresetsSrc = extractBetween(html, 'const EQ_PRESETS = {', 'function applyAutoEqProfile(profileId)');
    const applyAutoEqSrc = extractFn(html, 'function applyAutoEqProfile(profileId)');
    const rebuildDeckSrc = extractFn(html, 'function rebuildDeckRoute(deck)');
    const setBalSrc = extractFn(html, 'function setStereoBalance(value)');
    const applyCfSrc = extractFn(html, 'function applyCrossfeedAmount()');
    const applyToneSrc = extractFn(html, 'function applyToneControls()');
    const applyRgSrc = extractFn(html, 'function applyReplayGain(track)');

    const els = {
      'eq-preamp': makeMockEl('eq-preamp', '-3'),
      'eq-headroom': makeMockEl('eq-headroom'),
      'eq-curve-detail': makeMockEl('eq-curve-detail'),
      'eq-enabled': makeMockEl('eq-enabled'),
      'eq-preset': makeMockEl('eq-preset', 'custom'),
      'eq-button': makeMockEl('eq-button'),
      'autoeq-badge': makeMockEl('autoeq-badge'),
      'autoeq-desc': makeMockEl('autoeq-desc'),
      'autoeq-select': makeMockEl('autoeq-select', 'none'),
      'balance-slider': makeMockEl('balance-slider', '0'),
      'balance-label': makeMockEl('balance-label'),
      'tone-bass-slider': makeMockEl('tone-bass-slider', '0'),
      'tone-bass-val': makeMockEl('tone-bass-val'),
      'tone-treble-slider': makeMockEl('tone-treble-slider', '0'),
      'tone-treble-val': makeMockEl('tone-treble-val'),
      'tone-summary-label': makeMockEl('tone-summary-label'),
      'volume': makeMockEl('volume', '0')
    };
    els['eq-enabled'].checked = true;

    const destNode = makeMockNode('destination');
    const crossfeedNodes = {
      output: makeMockNode('cfOut'),
      gainL: makeMockNode('cfGainL'),
      gainR: makeMockNode('cfGainR'),
      filterL: makeMockNode('cfFilterL'),
      filterR: makeMockNode('cfFilterR'),
      delayL: makeMockNode('cfDelayL'),
      delayR: makeMockNode('cfDelayR')
    };
    const toneNodes = {
      input: makeMockNode('toneIn'),
      bass: makeMockNode('toneBass'),
      treble: makeMockNode('toneTreble'),
      _routedToTone: false
    };
    const makeDeck = () => ({
      router: makeMockNode('router'),
      preamp: makeMockNode('preamp'),
      direct: makeMockNode('direct'),
      replayGain: makeMockNode('replayGain'),
      filters: [makeMockNode('f0'), makeMockNode('f1'), makeMockNode('f2'), makeMockNode('f3'), makeMockNode('f4')]
    });
    const deckA = makeDeck();
    const deckB = makeDeck();

    const gainLog = [];
    const sandbox = {
      $: id => els[id] || null,
      library,
      NocturneAutoEqCue: require(path.join(ROOT, 'autoeq-cue.js')),
      localStorage: makeMockStorage(),
      renderEqBands: () => {},
      rebuildAudioRoutes: () => {},
      renderSignalPathChain: () => {},
      updateReplayGainUi: () => {},
      setGain: v => gainLog.push(v),
      toast: () => {},
      state: {
        currentId: null,
        tracks: [],
        bitPerfectEnabled: false,
        phaseInvert: false,
        bandSerial: 0,
        bands: [
          { type: 'lowshelf', frequency: 60, gain: 4, q: 0.707 },
          { type: 'peaking', frequency: 250, gain: 0, q: 1 },
          { type: 'peaking', frequency: 1000, gain: -2, q: 1 },
          { type: 'peaking', frequency: 4000, gain: 1, q: 1 },
          { type: 'highshelf', frequency: 12000, gain: 3, q: 0.707 }
        ],
        stereoBalance: 0,
        crossfeed: 0.5,
        crossfeedPreset: 'bauer',
        crossfeedNodes,
        toneBass: 3.5,
        toneTreble: -2.0,
        toneNodes,
        replayGainEnabled: true,
        replayGainMode: 'track',
        replayGainPreamp: 0,
        loudnessStandard: 'audiophile-album',
        loudnessAutoGuard: true,
        panner: makeMockNode('panner'),
        directAnalyser: makeMockNode('directAnalyser'),
        preLimiterAnalyser: makeMockNode('preLimiterAnalyser'),
        deckA,
        deckB,
        activeDeck: deckA,
        context: {
          state: 'suspended',
          sampleRate: 44100,
          currentTime: 1.5,
          destination: destNode,
          createBiquadFilter: () => makeMockNode('biquad')
        }
      },
      Math, Number, Boolean, String, Array
    };

    vm.runInNewContext(
      [applyEqSrc, eqPresetsSrc, applyAutoEqSrc, rebuildDeckSrc, setBalSrc, applyCfSrc, applyToneSrc, applyRgSrc].join('\n'),
      sandbox
    );

    // 1. applyEq on suspended AudioContext updates filter & preamp/direct .value directly
    sandbox.applyEq();
    assert.equal(deckA.filters[0].frequency.value, 60);
    assert.equal(deckA.filters[0].gain.value, 4);
    assert.ok(deckA.filters[0].gain.calls.some(c => c.op === 'cancel'));
    assert.ok(deckA.preamp.gain.value > 0 && deckA.preamp.gain.value < 1, 'Preamp gain must be set directly when suspended');
    assert.equal(deckA.direct.gain.value, 0);

    // 2. applyAutoEqProfile active profile sets #eq-preamp = '0' (preventing double preamp cut), 'none' resets to flat
    const profileId = Object.keys(sandbox.NocturneAutoEqCue.AUTOEQ_DATABASE).find(k => k !== 'none');
    assert.ok(profileId, 'AutoEQ database must have non-none profiles');
    els['eq-preamp'].value = '-5';
    sandbox.applyAutoEqProfile(profileId);
    assert.equal(els['eq-preamp'].value, '0', 'Active AutoEQ profile must reset #eq-preamp to 0');
    assert.equal(els['eq-preset'].value, 'custom');

    sandbox.applyAutoEqProfile('none');
    assert.equal(sandbox.state.autoEqProfile, 'none');
    assert.equal(els['eq-preamp'].value, '0');
    assert.equal(els['eq-preset'].value, 'flat');
    assert.ok(sandbox.state.bands.every(b => b.gain === 0), 'applyAutoEqProfile("none") must reset bands to flat');

    // 3. setStereoBalance on suspended context
    sandbox.setStereoBalance(-0.35);
    assert.equal(sandbox.state.panner.pan.value, -0.35);
    assert.ok(sandbox.state.panner.pan.calls.some(c => c.op === 'cancel'));

    // 4. applyCrossfeedAmount on suspended context
    sandbox.applyCrossfeedAmount();
    assert.ok(crossfeedNodes.gainL.gain.value > 0);
    assert.ok(crossfeedNodes.gainR.gain.value > 0);

    // 5. applyToneControls on suspended context & crossfeed -> tone routing -> flat restore
    sandbox.applyToneControls();
    assert.equal(toneNodes.bass.gain.value, 3.5);
    assert.equal(toneNodes.treble.gain.value, -2.0);
    assert.equal(toneNodes._routedToTone, true);
    assert.ok(crossfeedNodes.output.connectedTo.includes(toneNodes.input));

    sandbox.state.toneBass = 0;
    sandbox.state.toneTreble = 0;
    sandbox.applyToneControls();
    assert.equal(toneNodes._routedToTone, false);
    assert.ok(crossfeedNodes.output.connectedTo.includes(destNode), 'Flat tone must route crossfeedNodes.output back to destination');

    // 6. applyReplayGain on suspended context sets deck.replayGain.gain.value directly & preserves 0 volume
    sandbox.applyReplayGain({ id: 'rg1', replayGainTrackGain: -6, replayGainTrackPeak: 0.9 });
    assert.ok(deckA.replayGain.gain.value > 0.4 && deckA.replayGain.gain.value < 0.6);
    assert.equal(gainLog[gainLog.length - 1], 0, 'applyReplayGain must preserve 0 volume via Number.isFinite');

    // 7. rebuildDeckRoute sanitizes Nyquist-exceeding frequencies immediately on creation
    sandbox.state.bands = [{ type: 'peaking', frequency: 21000, gain: 6, q: 1 }];
    sandbox.rebuildDeckRoute(deckA);
    assert.ok(deckA.filters[0].frequency.value < 22050, 'rebuildDeckRoute must clamp/sanitize frequency below Nyquist');

    // Verify null-safe applyEq when #eq-preamp / #eq-headroom are absent
    delete els['eq-preamp'];
    delete els['eq-headroom'];
    assert.doesNotThrow(() => sandbox.applyEq(), 'applyEq must be null-safe when #eq-preamp or #eq-headroom is missing');
  });

  it('4. [R1-Contract] MainActivity.java sets STREAM_MUSIC volume stream, 45ms USB settle retry in rebuildAudioTrackWith16BitFallback, and index.html preserves 75ms native seek throttling & monotonic version >= 3.9.104', () => {
    const onCreateSlice = extractFn(mainJava, 'protected void onCreate(@Nullable Bundle savedInstanceState)');
    assert.ok(
      onCreateSlice.includes('setVolumeControlStream(AudioManager.STREAM_MUSIC);'),
      'MainActivity.onCreate must setVolumeControlStream(AudioManager.STREAM_MUSIC)'
    );

    const rebuildSlice = extractBetween(
      mainJava,
      'AudioAttributes audioAttributes,\n                AudioFormat audioFormat,\n                int bufferSize,\n                int sampleRate,\n                int channelMask,\n                int pcmEncoding,\n                @Nullable AudioDeviceInfo targetDevice,\n                int[] outTrackEncoding,\n                int[] outTrackSampleRate,\n                int epoch,\n                boolean allowUsbSettleRetry)',
      'if (pcmEncoding != AudioFormat.ENCODING_PCM_16BIT'
    );
    assert.ok(rebuildSlice.includes('boolean allowUsbSettleRetry'), 'rebuildAudioTrackWith16BitFallback must accept allowUsbSettleRetry');
    assert.ok(rebuildSlice.includes('if (allowUsbSettleRetry && isUsbTarget)'), 'Must gate USB settle retry on allowUsbSettleRetry && isUsbTarget');
    assert.ok(rebuildSlice.includes('Thread.sleep(45)'), 'Must wait 45ms for USB DAC settle before retrying');
    assert.ok(rebuildSlice.includes('findPreferredBitPerfectDevice()'), 'Must refresh preferred USB device after settle');
    assert.ok(rebuildSlice.includes('Api34AudioHelper.selectSupportedBitPerfectFormat'), 'Must re-query API 34 mixer format on settle retry');

    // 75ms native seek throttling with trailing flush
    assert.ok(html.includes('flushMiniNativeSeek') && html.includes('dispatchTouchNativeSeek') && html.includes('dispatchWfNativeSeek'));
    const miniSeekSlice = extractFn(html, 'const flushMiniNativeSeek = (payload, immediate) =>');
    const touchSeekSlice = extractFn(html, 'const dispatchTouchNativeSeek = (payload, immediateSeek) =>');
    const wfSeekSlice = extractFn(html, 'const dispatchWfNativeSeek = (payload, immediateSeek) =>');
    [miniSeekSlice, touchSeekSlice, wfSeekSlice].forEach((s, idx) => {
      assert.ok(s.includes('>= 75') && s.includes('seekBitPerfectPlayback'), `Seek throttle #${idx + 1} must enforce 75ms throttle`);
    });

    // Monotonic version sequencing rule: >= 3.9.104 / >= 158
    const mVer = sw.match(/^const CACHE_VERSION = 'v(\d+\.\d+\.\d+)';/m);
    const mCode = gradle.match(/^\s*versionCode = (\d+)\b/m);
    assert.ok(mVer && mCode);
    const parts = mVer[1].split('.').map(Number);
    assert.ok(parts[0] > 3 || (parts[0] === 3 && (parts[1] > 9 || (parts[1] === 9 && parts[2] >= 104))));
    assert.ok(Number(mCode[1]) >= 158);
  });
});
