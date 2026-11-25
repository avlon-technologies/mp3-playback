// Conformance tests for the loudness overview worker (web/overview-worker.js): decodes the whole file with our decoder and reports
// a profile for the seek bar; failures are reported, never thrown. (That it runs off the playback path is asserted in engine.test.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadWorker } from './helpers/worker-module.mjs';

const bytes = readFileSync(new URL('./fixtures/fx_stereo_44k_cbr128_joint.mp3', import.meta.url));
const w = await loadWorker('overview-worker.js');

test('progress messages grow to a complete 480-bucket loudness profile', () => {
  w.send({ type: 'overview', buffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
  const progress = w.posts.filter((m) => m.type === 'progress');
  const done = w.posts.find((m) => m.type === 'done');
  assert.ok(progress.length >= 2, 'incremental progress');
  assert.ok(progress.every((m, i) => i === 0 || m.fraction >= progress[i - 1].fraction));
  assert.equal(done.fraction, 1);
  assert.equal(done.rms.length, 480);
  assert.ok([...done.rms].every(Number.isFinite));
  assert.ok(Math.max(...done.rms) > 0.01, 'the profile reflects the audio level');
  assert.ok([...done.rms].filter((v) => v > 0).length > 400, 'buckets are filled across the whole track');
});

test('an unusable file is reported as failed, not thrown', () => {
  w.posts.length = 0;
  w.send({ type: 'overview', buffer: new TextEncoder().encode('not audio').buffer });
  assert.equal(w.posts.at(-1).type, 'failed');
  assert.match(w.posts.at(-1).message, /MP3/);
});
