'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const library = require('../library-utils.js');

function createParam(initial = 0) {
  return {
    value: initial,
    values: [],
    targets: [],
    setValueAtTime(value, time) {
      this.values.push({ value, time });
      this.value = value;
    },
    setTargetAtTime(value, time, timeConstant) {
      this.targets.push({ value, time, timeConstant });
    }
  };
}

function createNode(name) {
  return {
    name,
    connected: [],
    disconnected: false,
    connect(destination) { this.connected.push(destination); },
    disconnect() { this.disconnected = true; this.connected = []; }
  };
}

function createContext(sampleRate = 176400) {
  const context = {
    sampleRate,
    currentTime: 42.5,
    createBuffer(channels, length, rate) {
      const channelData = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate: rate,
        duration: length / rate,
        copyToChannel(source, channel) { channelData[channel].set(source); },
        getChannelData(channel) { return channelData[channel]; }
      };
    },
    createConvolver() {
      const node = createNode('convolver');
      let currentBuffer = null;
      Object.defineProperty(node, 'context', { value: context });
      Object.defineProperty(node, 'buffer', {
        get() { return currentBuffer; },
        set(value) {
          if (value && value.sampleRate !== context.sampleRate) throw new Error('sample-rate mismatch');
          currentBuffer = value;
        }
      });
      node.normalize = true;
      return node;
    },
    createGain() {
      const node = createNode('gain');
      node.gain = createParam(0);
      Object.defineProperty(node, 'context', { value: context });
      return node;
    }
  };
  return context;
}

test('BUG-15: same-context ConvolverNode buffer replacement crossfades the wet path', async () => {
  const context = createContext();
  const input = context.createGain();
  const output = context.createGain();
  const wetGain = context.createGain();
  const dryGain = context.createGain();
  const firstConvolver = context.createConvolver();
  input.connect(firstConvolver);
  firstConvolver.connect(wetGain);
  wetGain.connect(output);

  const roomState = {
    input,
    output,
    wetGain,
    dryGain,
    convolver: firstConvolver,
    wet: 0.35,
    activeProfile: 'concert_hall',
    bufferSampleRate: null
  };

  const first = library.reconcileConvolverImpulseForSampleRate(roomState, context, 'concert_hall');
  assert.equal(first.valid, true);
  assert.equal(first.regenerated, true);
  assert.equal(first.crossfaded, false);
  const oldBuffer = roomState.convolver.buffer;

  const second = library.reconcileConvolverImpulseForSampleRate(roomState, context, 'cathedral');
  assert.equal(second.valid, true);
  assert.equal(second.regenerated, true);
  assert.equal(second.crossfaded, true);
  assert.equal(second.crossfadeMs, 120);
  assert.notStrictEqual(roomState.convolver, firstConvolver);
  assert.notStrictEqual(roomState.wetGain, wetGain);
  assert.notStrictEqual(roomState.convolver.buffer, oldBuffer);
  assert.equal(roomState.convolver.buffer.sampleRate, context.sampleRate);
  assert.equal(wetGain.gain.targets.at(-1).value, 0);
  assert.equal(roomState.wetGain.gain.values[0].value, 0);
  assert.ok(roomState.wetGain.gain.targets.at(-1).value > 0);

  await new Promise(resolve => setTimeout(resolve, 150));
  assert.equal(firstConvolver.disconnected, true);
  assert.equal(wetGain.disconnected, true);
});

