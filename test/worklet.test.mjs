// Conformance tests for the audio output side (web/pcm-worklet.js): loaded unmodified with stub AudioWorkletProcessor /
// registerProcessor / currentFrame / sampleRate. The processor only ever outputs samples it was given; no decoding happens here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installWorkletEnv, newProcessor, render, ramp, decodeSample } from './helpers/env.mjs';

const SR = 44100;
const send = (p, m) => p.port.onmessage({ data: m });
const flush = (p, epoch = 1, position = 0, total = 100000) => send(p, { type: 'flush', epoch, position, total });
const chunk = (p, epoch, start, n, track = 'A', r = true) => { const d = ramp(track, start, n); send(p, { type: 'chunk', epoch, start, l: d.l, r: r ? d.r : null }); };
const last = (p, type) => p.port.posted.filter((m) => m.type === type).at(-1);

await installWorkletEnv(SR);

test('registers the player and the output tap', async () => {
  const p = newProcessor('pcm-player'); const t = newProcessor('output-tap');
  assert.ok(p && t);
});

test('plays queued samples in order and reports the position as samples consumed', () => {
  const p = newProcessor(); flush(p);
  chunk(p, 1, 0, 1000);
  send(p, { type: 'play' });
  const out = render(p, 4); // 512 samples
  assert.equal(p.pos, 512);
  // after the 5 ms fade-in every sample is exact and contiguous
  for (let i = 300; i < 512; i++) assert.equal(decodeSample(out.l[i]).n, i);
  render(p, 4);
  assert.equal(last(p, 'pos').pos, 1000, 'periodic report carries the consumed position (queue exhausted at 1000)');
});

test('a paused output consumes nothing and outputs silence', () => {
  const p = newProcessor(); flush(p); chunk(p, 1, 0, 4000);
  const out = render(p, 10);
  assert.ok([...out.l].every((v) => v === 0));
  assert.equal(p.pos, 0);
  assert.equal(last(p, 'pos').buffered, 4000);
});

test('pause fades over 5 ms, acknowledges with the exact position, keeps the queue; resume fades in and continues', () => {
  const p = newProcessor(); flush(p); chunk(p, 1, 0, 20000);
  send(p, { type: 'play' }); render(p, 20);
  const p0 = p.pos;
  send(p, { type: 'pause' });
  const out = render(p, 5);
  const nz = [...out.l].map((v, i) => [v, i]).filter(([v]) => v !== 0);
  const fade = nz.at(-1)[1] + 1;
  assert.ok(Math.abs(fade - SR * 0.005) <= 2, `fade ${fade} samples vs ${(SR * 0.005).toFixed(1)}`);
  const ack = last(p, 'paused');
  assert.equal(ack.pos, p0 + fade, 'position = samples actually played, including the fade');
  assert.equal(ack.buffered, 20000 - ack.pos);
  render(p, 50);
  assert.equal(p.pos, ack.pos, 'held');
  send(p, { type: 'play' });
  const res = render(p, 5);
  const first = [...res.l].findIndex((v) => v !== 0);
  assert.equal(first, 0, 'resumes on the first sample (gain already > 0)');
  assert.equal(decodeSample(res.l[400]).n, ack.pos + 400, 'continues at the queue head');
});

test('flush drops the queue and old chunks; chunks of a stale epoch are ignored', () => {
  const p = newProcessor(); flush(p, 1, 0); chunk(p, 1, 0, 5000, 'A');
  send(p, { type: 'play' }); render(p, 4);
  flush(p, 2, 10000);
  assert.equal(p.pos, 10000, 'position jumps to the flush position');
  chunk(p, 1, 512, 5000, 'A');                         // late chunk of the old epoch
  chunk(p, 2, 10000, 3000, 'B');
  const out = render(p, 8);
  const nz = [...out.l].map((v) => v).filter((v) => v !== 0);
  assert.ok(nz.length > 800);
  assert.ok(nz.every((v) => decodeSample(v).track === 'B'), 'nothing of epoch 1 is played after the flush');
  assert.equal(decodeSample(out.l[400]).n, 10000 + 400);
  assert.equal(last(p, 'flushed').epoch, 2);
});

test('underrun: silence, counted once per gap, position does not advance; playback resumes when data arrives', () => {
  const p = newProcessor(); flush(p); chunk(p, 1, 0, 300);
  send(p, { type: 'play' });
  render(p, 6);                                        // 768 samples: 300 played then starved
  assert.equal(p.pos, 300);
  assert.equal(p.underruns, 1, 'one underrun for the whole gap');
  chunk(p, 1, 300, 1000);
  const out = render(p, 4);
  assert.equal(p.pos, 300 + 512);
  assert.equal(decodeSample(out.l[300]).n, 600);
});

test('end of track: reported once when eof is set and the queue is drained; position = total', () => {
  const p = newProcessor(); flush(p, 1, 0, 700); chunk(p, 1, 0, 700);
  send(p, { type: 'eof', epoch: 1 }); send(p, { type: 'play' });
  render(p, 3);                                        // 384 samples: not yet at the end
  assert.equal(p.port.posted.filter((m) => m.type === 'ended').length, 0);
  const out = render(p, 5);                            // passes the end
  const ended = p.port.posted.filter((m) => m.type === 'ended');
  assert.equal(ended.length, 1);
  assert.equal(ended[0].pos, 700);
  assert.equal(ended[0].playing, false);
  assert.equal(p.pos, 700);
  const tail = [...out.l].map((v, i) => [v, i]).filter(([v]) => v !== 0).at(-1);
  assert.equal(decodeSample(tail[0]).n, 699, 'last sample played');
  const more = render(p, 5);
  assert.ok([...more.l].every((v) => v === 0));
  assert.equal(p.port.posted.filter((m) => m.type === 'ended').length, 1, 'no repeat');
  // eof of an old epoch is ignored
  const q = newProcessor(); flush(q, 3, 0, 10); send(q, { type: 'eof', epoch: 2 }); assert.equal(q.eof, false);
});

test('mono chunks are played on both channels; samples are clamped to [-1, 1]', () => {
  const p = newProcessor(); flush(p);
  send(p, { type: 'chunk', epoch: 1, start: 0, l: Float32Array.from({ length: 600 }, (_, i) => (i % 2 ? 3 : -3)), r: null });
  send(p, { type: 'play' });
  const out = render(p, 5);
  assert.deepEqual([...out.l.slice(400, 420)], [...out.r.slice(400, 420)]);
  assert.ok([...out.l].every((v) => v >= -1 && v <= 1));
  assert.equal(out.l[401], 1); assert.equal(out.l[402], -1);
});

test('position reports are posted every 8 quanta with buffered/underrun state', () => {
  const p = newProcessor(); flush(p); chunk(p, 1, 0, 30000); send(p, { type: 'play' });
  const before = p.port.posted.filter((m) => m.type === 'pos').length;
  render(p, 24);
  assert.equal(p.port.posted.filter((m) => m.type === 'pos').length - before, 3);
  const r = last(p, 'pos');
  assert.equal(r.playing, true); assert.equal(r.epoch, 1); assert.equal(r.buffered, 30000 - 24 * 128); assert.equal(r.underrun, false);
});

test('output tap passes audio through unchanged and records exactly what it passed when armed', () => {
  const t = newProcessor('output-tap');
  const inp = [[Float32Array.from({ length: 128 }, (_, i) => i / 1000), Float32Array.from({ length: 128 }, (_, i) => -i / 1000)]];
  const out1 = [[new Float32Array(128), new Float32Array(128)]];
  t.process(inp, out1);
  assert.deepEqual([...out1[0][0]], [...inp[0][0]], 'transparent');
  send(t, { type: 'arm' });
  for (let q = 0; q < 3; q++) t.process(inp, [[new Float32Array(128), new Float32Array(128)]]);
  send(t, { type: 'disarm' });
  const cap = t.port.posted.find((m) => m.type === 'capture');
  assert.equal(cap.l.length, 384);
  assert.deepEqual([...cap.l.slice(0, 128)], [...inp[0][0]]);
  assert.deepEqual([...cap.r.slice(256)], [...inp[0][1]]);
  assert.equal(cap.sampleRate, SR);
});

test('a seek issued during the pause fade is silent and holds the target position (found by the acceptance scenario seek-lands-and-keeps-mode)', () => {
  const p = newProcessor(); flush(p); chunk(p, 1, 0, 20000);
  send(p, { type: 'play' }); render(p, 20);
  send(p, { type: 'pause' });                    // fade not yet rendered: a flush arrives at once, as in "pause, then seek"
  flush(p, 2, 50000); chunk(p, 2, 50000, 20000);
  const out = render(p, 20);
  assert.ok([...out.l].every((v) => v === 0), 'no sound of the new position while paused');
  assert.equal(p.pos, 50000, 'position is exactly the seek target (nothing consumed)');
  assert.equal(last(p, 'paused').pos, 50000);
  send(p, { type: 'play' });                     // resuming plays from the target
  const res = render(p, 4);
  assert.equal(decodeSample(res.l[400]).n, 50000 + 400);
});

test('a flush while playing keeps playing at full gain (seek during playback has no dip)', () => {
  const p = newProcessor(); flush(p); chunk(p, 1, 0, 20000);
  send(p, { type: 'play' }); render(p, 20);
  flush(p, 2, 9000); chunk(p, 2, 9000, 5000);
  const out = render(p, 2);
  assert.equal(decodeSample(out.l[0]).n, 9000, 'first sample after the flush is played at gain 1');
});
