'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const library = require('../library-utils.js');

describe('BUG-14 CUE MediaSession seek boundaries', () => {
  it('uses the narrower cueEnd window when duration metadata is too long', () => {
    const cue = { id: 'cue-inconsistent', cueStart: 100, cueEnd: 250, duration: 240 };
    const window = library.resolveCuePlaybackWindow(cue, 900);
    assert.deepEqual(window, { isCue: true, cueStart: 100, cueEnd: 250, duration: 150 });

    const position = library.calculateTrackPlaybackPosition(300, cue, 900);
    assert.equal(position.trackDuration, 150);
    assert.equal(position.trackCurrentTime, 150);
    assert.equal(position.progressFraction, 1);
  });

  it('clamps seekforward to cueEnd and reports the same relative position to MediaSession UI', () => {
    const cue = { id: 'cue-forward', cueStart: 100, cueEnd: 250, duration: 240 };
    const result = library.calculateSeekTargetTime(0, cue, 900, {
      delta: 30,
      currentRawTime: 240
    });
    assert.equal(result.targetAbsoluteTime, 249.85);
    assert.equal(result.targetTrackTime, 149.85);
    assert.equal(result.targetAbsoluteTime < cue.cueEnd, true);
    assert.equal(result.targetTrackTime <= result.trackDuration, true);
  });

  it('clamps seekbackward from a stale position after cueEnd back into the same CUE segment', () => {
    const cue = { id: 'cue-stale', cueStart: 100, cueEnd: 220, duration: 200 };
    const result = library.calculateSeekTargetTime(0, cue, 900, {
      delta: -10,
      currentRawTime: 500
    });
    assert.equal(result.targetAbsoluteTime, 219.85);
    assert.equal(result.targetTrackTime, 119.85);
    assert.equal(result.targetAbsoluteTime >= cue.cueStart, true);
    assert.equal(result.targetAbsoluteTime < cue.cueEnd, true);
  });

  it('keeps MediaSession position duration and position inside the same cue window', () => {
    const cue = { id: 'cue-position', cueStart: 400, cueEnd: 512, duration: 200 };
    const state = library.resolveMediaSessionPositionState(
      { currentTime: 800, duration: 3600, playbackRate: 1 },
      cue
    );
    assert.equal(state.duration, 112);
    assert.equal(state.position, 112);
    assert.equal(state.position <= state.duration, true);
  });

  it('wires MediaSession delta actions through the CUE-aware seek helper', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    const mediaStart = html.indexOf("const seekByMediaSessionOffset = delta =>");
    const mediaEnd = html.indexOf("action('seekto'", mediaStart);
    assert.ok(mediaStart > 0 && mediaEnd > mediaStart);
    const mediaBlock = html.slice(mediaStart, mediaEnd);
    assert.match(mediaBlock, /library\.calculateSeekTargetTime\(0, curTrack/);
    assert.match(mediaBlock, /action\('seekbackward', event => seekByMediaSessionOffset/);
    assert.match(mediaBlock, /action\('seekforward', event => seekByMediaSessionOffset/);
  });
});

