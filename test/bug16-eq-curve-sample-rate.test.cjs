const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function makeParam(initial) {
  return {
    value: initial,
    cancelScheduledValues() {},
    setTargetAtTime() {}
  };
}

function makeDeck() {
  return {
    filters: [{
      type: 'peaking',
      frequency: makeParam(1000),
      Q: makeParam(1),
      gain: makeParam(0)
    }],
    preamp: { gain: makeParam(1) },
    direct: { gain: makeParam(0) },
    router: { disconnect() {} }
  };
}

test('BUG-16 refreshes the visible EQ curve when a live AudioContext changes sample rate', () => {
  const updateStart = indexHtml.indexOf('function updateEqCurveDisplay() {');
  const applyStart = indexHtml.indexOf('function applyEq() {', updateStart);
  const rebuildStart = indexHtml.indexOf('function rebuildAudioRoutes() {');
  const setupStart = indexHtml.indexOf('function setupAudio() {', rebuildStart);
  assert.ok(updateStart >= 0 && applyStart > updateStart, 'EQ curve refresh helper must be extractable');
  assert.ok(rebuildStart >= 0 && setupStart > rebuildStart, 'Audio route rebuild must be extractable');

  const updateSource = indexHtml.slice(updateStart, applyStart);
  const rebuildSource = indexHtml.slice(rebuildStart, setupStart);
  assert.match(rebuildSource, /updateEqCurveDisplay\(\);/, 'rebuildAudioRoutes must refresh the curve after rebuilding for the new sample rate');

  const detail = { textContent: '' };
  const state = {
    context: { sampleRate: 44100, currentTime: 2, destination: {} },
    bands: [{ type: 'peaking', frequency: 16000, gain: 6, q: 0.8 }],
    deckA: makeDeck(),
    deckB: makeDeck(),
    analyser: {},
    directAnalyser: { disconnect() {}, connect() {} },
    activeAnalyser: null,
    bitPerfectEnabled: false,
    phaseInvert: false,
    panner: null
  };
  const library = {
    calculateCombinedEqCurve(_bands, _frequencies, sampleRate) {
      return { peakBoostDb: sampleRate >= 176400 ? 6.0 : 1.2, peakCutDb: 0 };
    },
    formatEqCurveSummary(curve) {
      return `peak:${curve.peakBoostDb.toFixed(1)}`;
    },
    sanitizeBiquadFilterParams(band) { return band; },
    reconcileAudioNodeGraphForSampleRate() {}
  };
  const $ = id => {
    if (id === 'eq-curve-detail') return detail;
    if (id === 'eq-preamp') return { value: '0' };
    if (id === 'eq-enabled') return { checked: true };
    return null;
  };
  const updateEqCurveDisplay = new Function('state', '$', 'library', `${updateSource}\nreturn updateEqCurveDisplay;`)(state, $, library);
  const rebuildAudioRoutes = new Function(
    'state', '$', 'rebuildDeckRoute', 'library', 'updateEqCurveDisplay', 'updateRoomAcousticsUi', 'audio', 'standbyAudio',
    `${rebuildSource}\nreturn rebuildAudioRoutes;`
  )(
    state,
    $,
    () => {},
    library,
    updateEqCurveDisplay,
    () => {},
    { volume: 1 },
    { volume: 1 }
  );

  rebuildAudioRoutes();
  assert.equal(detail.textContent, 'peak:1.2', '44.1 kHz response must be shown after the first route build');

  state.context.sampleRate = 176400;
  rebuildAudioRoutes();
  assert.equal(detail.textContent, 'peak:6.0', 'DSD128 176.4 kHz response must replace stale 44.1 kHz UI telemetry');
});

test('BUG-16 applies the new context sample rate to the curve helper and keeps the route rebuild wiring intact', () => {
  const applyStart = indexHtml.indexOf('function applyEq() {');
  const rebuildStart = indexHtml.indexOf('function rebuildAudioRoutes() {');
  const setupStart = indexHtml.indexOf('function setupAudio() {', rebuildStart);
  const applySource = indexHtml.slice(applyStart, rebuildStart);
  const rebuildSource = indexHtml.slice(rebuildStart, setupStart);
  assert.match(applySource, /updateEqCurveDisplay\(\)/, 'interactive EQ changes must use the same sample-rate-aware display path');
  assert.match(rebuildSource, /state\.context\.sampleRate/, 'route rebuild must read the active AudioContext rate');
  assert.match(rebuildSource, /updateEqCurveDisplay\(\);/, 'route rebuild must refresh the open EQ panel after a sample-rate transition');
});
