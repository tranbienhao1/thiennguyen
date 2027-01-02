const test = require('node:test');
const assert = require('node:assert/strict');

const LyricsUtils = require('../lyrics-utils.js');

test('BUG-17 preserves ordered export timestamps after a large negative LRC offset', () => {
  const source = [
    '[ti:Offset regression]',
    '[offset:-5000]',
    '[00:02.00]First line',
    '[00:03.00]Second line',
    '[00:08.00]Third line'
  ].join('\n');

  const parsed = LyricsUtils.parseLrc(source, { applyOffset: true });
  assert.deepEqual(
    parsed.lines.map(line => line.start_ms),
    [0, 10, 3000],
    'clamped lines must keep their original order with the minimum LRC centisecond spacing'
  );

  const exported = LyricsUtils.serializeLrc(parsed);
  assert.equal(exported.includes('[offset:-5000]'), false, 'an already-applied offset must not be applied twice on export');
  assert.match(exported, /\[00:00\.00\]First line/);
  assert.match(exported, /\[00:00\.01\]Second line/);
  assert.match(exported, /\[00:03\.00\]Third line/);
});

test('BUG-17 keeps simultaneous source timestamps unchanged when no offset was applied', () => {
  const source = '[offset:-5000]\n[00:02.00]A\n[00:02.00]B';
  const parsed = LyricsUtils.parseLrc(source);
  const exported = LyricsUtils.serializeLrc(parsed);
  assert.deepEqual(parsed.lines.map(line => line.start_ms), [2000, 2000]);
  assert.match(exported, /\[offset:-5000\]/);
  assert.equal((exported.match(/\[00:02\.00\]/g) || []).length, 2);
});
