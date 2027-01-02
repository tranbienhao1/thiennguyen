const test = require('node:test');
const assert = require('node:assert/strict');

const library = require('../library-utils.js');

const BANDS = [
  { type: 'lowshelf', frequency: 80, gain: 4, q: 0.71 },
  { type: 'peaking', frequency: 1200, gain: 3.5, q: 1.1 },
  { type: 'highshelf', frequency: 12000, gain: -2, q: 0.8 }
];

test('OPT-15 reuses the logarithmic EQ frequency/trigonometric grid for repeated 60fps updates', () => {
  const outBuffers = {
    frequenciesHz: new Float32Array(512),
    magnitudeDb: new Float32Array(512),
    phaseDeg: new Float32Array(512)
  };
  const options = {
    sampleRate: 192000,
    pointCount: 512,
    minFreqHz: 20,
    maxFreqHz: 20000,
    outBuffers
  };

  const first = library.evaluateParametricEqResponseCurve(BANDS, options);
  const baselineMagnitude = Array.from(first.magnitudeDb);
  const baselinePhase = Array.from(first.phaseDeg);
  assert.equal(first.frequencyGridCacheHit, false);
  assert.equal(first.frequenciesHz, outBuffers.frequenciesHz);

  const second = library.evaluateParametricEqResponseCurve(
    BANDS.map(band => ({ ...band, gain: band.gain + 0.25 })),
    options
  );
  assert.equal(second.frequencyGridCacheHit, true);
  assert.equal(second.frequenciesHz, outBuffers.frequenciesHz);
  assert.notDeepEqual(Array.from(second.magnitudeDb), baselineMagnitude);
  assert.notDeepEqual(Array.from(second.phaseDeg), baselinePhase);

  const expectedFirst = 20;
  const expectedLast = 20000;
  assert.ok(Math.abs(second.frequenciesHz[0] - expectedFirst) < 0.001);
  assert.ok(Math.abs(second.frequenciesHz[511] - expectedLast) < 0.01);
  for (let i = 1; i < second.frequenciesHz.length; i++) {
    assert.ok(second.frequenciesHz[i] > second.frequenciesHz[i - 1], `frequency grid must be strictly increasing at ${i}`);
  }
});

test('OPT-15 keeps custom frequency arrays numerically compatible with the cached logarithmic path', () => {
  const frequencies = [20, 100, 1000, 8000, 20000];
  const cachedPath = library.evaluateParametricEqResponseCurve(BANDS, {
    sampleRate: 48000,
    frequencies,
    pointCount: frequencies.length
  });
  const customPath = library.evaluateParametricEqResponseCurve(BANDS, { sampleRate: 48000, frequencies });

  assert.equal(cachedPath.frequencyGridCacheHit, false);
  assert.equal(customPath.frequencyGridCacheHit, false);
  assert.deepEqual(Array.from(customPath.frequenciesHz), frequencies);
  for (let i = 0; i < frequencies.length; i++) {
    assert.ok(Math.abs(customPath.magnitudeDb[i] - cachedPath.magnitudeDb[i]) < 1e-5);
    assert.ok(Math.abs(customPath.phaseDeg[i] - cachedPath.phaseDeg[i]) < 1e-5);
  }
});
