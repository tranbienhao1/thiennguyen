const test = require('node:test');
const assert = require('node:assert/strict');

const LyricsEditorUI = require('../lyrics-editor-ui.js');

test('UPG-17 reports a real [length:] mismatch against the AudioBuffer duration', () => {
  assert.equal(typeof LyricsEditorUI.evaluateLyricsDurationAlignment, 'function');
  const result = LyricsEditorUI.evaluateLyricsDurationAlignment(
    { length: '03:00' },
    184000,
    { toleranceMs: 500 }
  );

  assert.equal(result.status, 'mismatch');
  assert.equal(result.lrcLengthMs, 180000);
  assert.equal(result.audioDurationMs, 184000);
  assert.equal(result.deltaMs, -4000);
  assert.equal(result.shouldWarn, true);
  assert.match(result.message, /4s|4000ms/);
});

test('UPG-17 keeps aligned lengths quiet and normalizes the tag in one action', () => {
  const aligned = LyricsEditorUI.evaluateLyricsDurationAlignment(
    { length: '03:04' },
    184000,
    { toleranceMs: 500 }
  );
  assert.equal(aligned.status, 'aligned');
  assert.equal(aligned.shouldWarn, false);

  assert.equal(typeof LyricsEditorUI.normalizeLyricsDurationMetadata, 'function');
  const metadata = { title: 'Demo', length: '03:00', duration_ms: 180000 };
  const normalized = LyricsEditorUI.normalizeLyricsDurationMetadata(metadata, 184250);
  assert.equal(normalized.length, '03:04.25');
  assert.equal(normalized.duration_ms, 184250);
  assert.equal(metadata.length, '03:00', 'normalization must not mutate the editor source object');
});
