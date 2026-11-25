// Conformance tests for the decoder worker protocol (web/decoder-worker.js): open / read / seek, run in Node with the real decoder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeAll } from '../src/decoder/mp3file.js';
import { loadWorker } from './helpers/worker-module.mjs';

const bytes = readFileSync(new URL('./fixtures/fx_stereo_44k_vbr_v2.mp3', import.meta.url));
const copy = () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
const w = await loadWorker('decoder-worker.js');
const full = decodeAll(new Uint8Array(copy()));

test('open reports the format and the exact trimmed length', () => {
  w.send({ type: 'open', id: 1, buffer: copy() });
  const m = w.posts.at(-1);
  assert.equal(m.type, 'opened'); assert.equal(m.id, 1);
  assert.equal(m.info.sampleRate, 44100); assert.equal(m.info.channels, 2);
  assert.equal(m.info.totalSamples, full.channels[0].length);
  assert.equal(m.info.vbr, true); assert.equal(m.info.layer, 3);
  assert.ok(m.info.frameCount > 100 && m.info.samplesPerFrame === 1152);
});

test('read returns contiguous chunks that equal the continuous decode, tagged with the epoch', () => {
  w.send({ type: 'open', id: 2, buffer: copy() });
  w.send({ type: 'read', epoch: 5, frames: 12 });
  w.send({ type: 'read', epoch: 5, frames: 12 });
  const [a, b] = w.posts.filter((m) => m.type === 'chunk').slice(-2);
  assert.equal(a.epoch, 5);
  assert.equal(a.start, 0);
  assert.equal(b.start, a.l.length);
  assert.ok(a.l instanceof Float32Array && a.r instanceof Float32Array);
  assert.deepEqual([...a.l.slice(0, 2000)], [...full.channels[0].slice(0, 2000)]);
  assert.deepEqual([...b.r.slice(0, 2000)], [...full.channels[1].slice(a.l.length, a.l.length + 2000)]);
});

test('seek then read starts exactly at the target sample with the same audio as continuous decode', () => {
  w.send({ type: 'open', id: 3, buffer: copy() });
  const target = 77777;
  w.send({ type: 'seek', epoch: 9, sample: target });
  assert.equal(w.posts.at(-1).type, 'seeked'); assert.equal(w.posts.at(-1).epoch, 9);
  w.send({ type: 'read', epoch: 9, frames: 8 });
  const c = w.posts.at(-1);
  assert.equal(c.type, 'chunk'); assert.equal(c.start, target); assert.equal(c.epoch, 9);
  let maxd = 0; for (let i = 0; i < c.l.length; i++) maxd = Math.max(maxd, Math.abs(c.l[i] - full.channels[0][target + i]));
  assert.ok(maxd < 1e-7, 'seek-decoded audio equals continuous decode: ' + maxd);
});

test('the last chunk is flagged done and ends exactly at the track length', () => {
  w.send({ type: 'open', id: 4, buffer: copy() });
  w.send({ type: 'seek', epoch: 1, sample: full.channels[0].length - 3000 });
  w.send({ type: 'read', epoch: 1, frames: 12 });
  const c = w.posts.at(-1);
  assert.equal(c.done, true);
  assert.equal(c.start + c.l.length, full.channels[0].length);
});

test('opening unusable data answers with a typed error and the request id', () => {
  w.send({ type: 'open', id: 7, buffer: new TextEncoder().encode('definitely not an mp3 file at all, just text').buffer });
  const m = w.posts.at(-1);
  assert.equal(m.type, 'error'); assert.equal(m.id, 7); assert.equal(m.code, 'not-mp3');
  assert.match(m.message, /MP3/);
});
