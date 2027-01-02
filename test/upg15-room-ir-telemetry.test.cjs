'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const library = require('../library-utils.js');

function createContext(sampleRate) {
  const context = {
    sampleRate,
    currentTime: 10,
    createBuffer(channels, length, rate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate: rate,
        duration: length / rate,
        copyToChannel(source, channel) { data[channel].set(source); },
        getChannelData(channel) { return data[channel]; }
      };
    },
    createConvolver() {
      let currentBuffer = null;
      return {
        context,
        normalize: true,
        connect() {},
        disconnect() {},
        get buffer() { return currentBuffer; },
        set buffer(value) {
          if (value && value.sampleRate !== sampleRate) throw new Error('sample-rate mismatch');
          currentBuffer = value;
        }
      };
    },
    createGain() {
      return {
        gain: {
          value: 0,
          setValueAtTime(value) { this.value = value; },
          setTargetAtTime(value) { this.value = value; }
        },
        connect() {},
        disconnect() {}
      };
    }
  };
  return context;
}

test('UPG-15: reconciler exposes measured IR telemetry for the active room buffer', () => {
  const context = createContext(176400);
  const room = {
    input: context.createGain(),
    output: context.createGain(),
    dryGain: context.createGain(),
    wetGain: context.createGain(),
    convolver: context.createConvolver(),
    activeProfile: 'concert_hall',
    wet: 0.35,
    bufferSampleRate: null,
    lastImpulseMeta: null
  };

  const result = library.reconcileConvolverImpulseForSampleRate(room, context, 'concert_hall');
  assert.equal(result.valid, true);
  assert.equal(result.targetSampleRate, 176400);
  assert.equal(result.lastImpulseMeta.sampleRate, 176400);
  assert.equal(result.lastImpulseMeta.frames, result.length);
  assert.equal(result.lastImpulseMeta.length, result.audioBuffer.length);
  assert.equal(result.lastImpulseMeta.earlyReflectionDelayMs, 24);
  assert.equal(result.lastImpulseMeta.gainCompensation, result.irData.gainCompensation);
  assert.deepEqual(room.lastImpulseMeta, result.lastImpulseMeta);
});

test('UPG-15: bypass clears stale telemetry instead of displaying an old impulse response', () => {
  const context = createContext(96000);
  const room = {
    input: context.createGain(),
    output: context.createGain(),
    dryGain: context.createGain(),
    wetGain: context.createGain(),
    convolver: context.createConvolver(),
    activeProfile: 'studio',
    wet: 0.2,
    bufferSampleRate: null
  };
  library.reconcileConvolverImpulseForSampleRate(room, context, 'studio');
  assert.ok(room.lastImpulseMeta);
  const bypass = library.reconcileConvolverImpulseForSampleRate(room, context, 'bypass');
  assert.equal(bypass.bypassed, true);
  assert.equal(bypass.lastImpulseMeta, null);
  assert.equal(room.lastImpulseMeta, null);
});

test('UPG-15: Room Acoustics UI contains all four real IR telemetry fields and refreshes them', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  for (const id of [
    'room-acoustics-telemetry',
    'room-acoustics-sample-rate',
    'room-acoustics-frames',
    'room-acoustics-early-reflection',
    'room-acoustics-gain-compensation'
  ]) {
    assert.ok(html.includes(`id="${id}"`), `missing ${id}`);
  }
  const updateStart = html.indexOf('function updateRoomAcousticsUi() {');
  const updateEnd = html.indexOf('// Pha A — Sub-Bass Transient Punch', updateStart);
  const update = html.slice(updateStart, updateEnd);
  assert.match(update, /lastImpulseMeta/);
  assert.match(update, /sampleRate/);
  assert.match(update, /earlyReflectionDelayMs/);
  assert.match(update, /gainCompensation/);
  const handlerStart = html.indexOf("const roomSelect = $('room-acoustics-select');");
  const handlerEnd = html.indexOf('const roomWetInput =', handlerStart);
  const handler = html.slice(handlerStart, handlerEnd);
  assert.match(handler, /const selectedProfile = event\.target\.value/);
  assert.match(handler, /applyRoomAcoustics\(selectedProfile,/);
});

