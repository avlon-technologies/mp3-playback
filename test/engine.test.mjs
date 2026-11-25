// Conformance tests for the playback engine (web/player.js) with stubbed Worker / AudioContext / AudioWorkletNode.
// Tests marked "integrated" bridge the player's AudioWorkletNode to the REAL processor in web/pcm-worklet.js and feed it
// position-encoding PCM, so what comes out of the render quanta shows exactly which samples the output would play.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Player } from '../web/player.js';
import {
  installPlayerEnv, openOk, autoServe, INFO, ramp, decodeSample, fakeFile, until, ticks, renderAsync, newProcessor, CHUNK, FakeWorker,
} from './helpers/env.mjs';

const SR = 44100;
const node = (env) => env.contexts.at(-1).nodes.find((n) => n.name === 'pcm-player');
const posted = (env, type) => node(env).port.posted.filter((m) => m.type === type);
const settle = () => ticks(6);

// ---------------------------------------------------------------------------------------------------------------------------------
test('read-ahead: one decode request in flight, stops at about 1.5 s queued, resumes as the output consumes', async () => {
  const env = await installPlayerEnv();
  const player = new Player();
  const w = await openOk(env, player);
  assert.equal(player.state, 'playing');
  const reads = () => w.of('read').length;
  assert.equal(reads(), 1, 'exactly one request is in flight after opening');
  const epoch = player.epoch;
  let delivered = 0;
  while (reads() > delivered && delivered < 20) {
    assert.equal(reads() - delivered, 1, 'never more than one request outstanding');
    w.emit({ type: 'chunk', epoch, start: delivered * CHUNK, ...ramp('A', delivered * CHUNK, CHUNK), done: false, concealed: 0 });
    delivered++;
    await settle();
  }
  const queuedSeconds = (delivered * CHUNK) / SR;
  assert.ok(queuedSeconds > 1.5 && queuedSeconds < 1.5 + CHUNK / SR + 0.01, `stopped after ${queuedSeconds.toFixed(2)} s queued`);
  assert.equal(reads(), delivered, 'no request is pending once the target is reached');
  assert.equal(player.reading, false);
  // the output consumes 1 s: the engine asks for more, again one at a time
  node(env).port.onmessage({ data: { type: 'pos', epoch, pos: SR, playing: true, buffered: 0, underrun: false, underruns: 0 } });
  assert.equal(reads(), delivered + 1);
  node(env).port.onmessage({ data: { type: 'pos', epoch, pos: SR + 1, playing: true, buffered: 0, underrun: false, underruns: 0 } });
  assert.equal(reads(), delivered + 1, 'still only one in flight');
  // chunks reach the output with their absolute start positions
  const chunks = posted(env, 'chunk');
  assert.equal(chunks.length, delivered);
  assert.deepEqual(chunks.map((c) => c.start), Array.from({ length: delivered }, (_, i) => i * CHUNK));
  assert.ok(chunks.every((c) => c.epoch === epoch));
});

// ---------------------------------------------------------------------------------------------------------------------------------
test('a failed open leaves the current track playing and untouched', async () => {
  const env = await installPlayerEnv();
  const player = new Player();
  const wA = await openOk(env, player, { name: 'good.mp3' });
  const epoch = player.epoch, ctx = env.contexts.at(-1);
  const nodeMsgsBefore = node(env).port.posted.length;
  const p = player.open(fakeFile('bad.mp3'));
  await until(() => env.workers.length >= 3 && env.workers.at(-1).sent.some((m) => m.type === 'open'), 'second open request');
  const wBad = env.workers.at(-1);
  wBad.emit({ type: 'error', id: wBad.of('open')[0].id, code: 'not-mp3', message: 'This file does not contain MP3 audio.' });
  await p;
  assert.equal(player.error.code, 'not-mp3');
  assert.equal(player.error.fileName, 'bad.mp3');
  assert.equal(player.state, 'playing', 'still playing the previous track');
  assert.equal(player.fileName, 'good.mp3');
  assert.equal(player.epoch, epoch, 'epoch unchanged: the previous audio was not flushed');
  assert.equal(wA.terminated, false, 'previous decoder worker kept');
  assert.equal(wBad.terminated, true, 'the failed attempt is cleaned up');
  assert.equal(ctx.closed, false);
  const newMsgs = node(env).port.posted.slice(nodeMsgsBefore);
  assert.ok(!newMsgs.some((m) => m.type === 'flush' || m.type === 'pause'), 'output was not told to stop or flush');
});

test('bad input is recoverable: error with nothing loaded, then a good file plays; worker start failure is reported', async () => {
  const env = await installPlayerEnv();
  const player = new Player();
  const p = player.open(fakeFile('notes.txt.mp3'));
  await until(() => env.workers.length === 1 && env.workers[0].sent.length === 1, 'open request');
  env.workers[0].emit({ type: 'error', id: env.workers[0].of('open')[0].id, code: 'not-mp3', message: 'no audio here' });
  await p;
  assert.equal(player.state, 'idle');
  assert.equal(player.error.message, 'no audio here');
  assert.equal(player.info, null);
  await openOk(env, player, { name: 'ok.mp3' });
  assert.equal(player.state, 'playing');
  assert.equal(player.error, null, 'the error is cleared by the next open');
  // the worker itself failing to start
  const p2 = player.open(fakeFile('broken-worker.mp3'));
  await until(() => env.workers.at(-1).sent.some((m) => m.type === 'open') && env.workers.at(-1).url === '/decoder-worker.js' && env.workers.length === 4, 'third open');
  env.workers.at(-1).onerror({ message: 'boom' });
  await p2;
  assert.match(player.error.message, /could not start.*boom/);
  assert.equal(player.state, 'playing');
});

// ---------------------------------------------------------------------------------------------------------------------------------
test('stale-epoch chunks and stale position reports are dropped', async () => {
  const env = await installPlayerEnv();
  const player = new Player();
  const w = await openOk(env, player);
  const oldEpoch = player.epoch;
  await player.seek(5);
  assert.equal(player.epoch, oldEpoch + 1);
  const chunksBefore = posted(env, 'chunk').length, buffered = player.bufferedEnd;
  w.emit({ type: 'chunk', epoch: oldEpoch, start: 0, ...ramp('A', 0, CHUNK), done: false, concealed: 0 });
  await settle();
  assert.equal(posted(env, 'chunk').length, chunksBefore, 'old-epoch chunk never reaches the output');
  assert.equal(player.bufferedEnd, buffered);
  assert.equal(player.reading, true, 'the new epoch read is still the one in flight');
  const pos = player.pos;
  node(env).port.onmessage({ data: { type: 'pos', epoch: oldEpoch, pos: 123456, playing: true, buffered: 0, underruns: 7 } });
  assert.equal(player.pos, pos, 'old-epoch position report ignored');
  assert.equal(player.underruns, 0);
  node(env).port.onmessage({ data: { type: 'ended', epoch: oldEpoch, pos: 441000 } });
  assert.notEqual(player.state, 'ended', 'old-epoch end-of-track ignored');
  // a current-epoch report is honoured
  node(env).port.onmessage({ data: { type: 'pos', epoch: player.epoch, pos: pos + 10, playing: true, buffered: 0, underruns: 0 } });
  assert.equal(player.pos, pos + 10);
});

test('integrated: tracks never mix after opening a second file or after a seek', async () => {
  const env = await installPlayerEnv({ bridge: true });
  const player = new Player();
  await openOk(env, player, { name: 'A.mp3', serve: { track: 'A' } });
  const proc = node(env).proc;
  let out = await renderAsync(proc, 60);
  assert.ok([...out.l].some((v) => v > 0), 'track A is audible');
  // ---- open B while A plays
  await openOk(env, player, { name: 'B.mp3', serve: { track: 'B' } });
  out = await renderAsync(proc, 400);
  const nonzero = [...out.l].filter((v) => v !== 0);
  assert.ok(nonzero.length > 10000, 'track B is audible');
  assert.ok(nonzero.every((v) => decodeSample(v).track === 'B'), 'no sample of track A after the switch');
  assert.ok([...out.r].every((v) => v <= 0), 'right channel also B only');
  // ---- seek inside B: everything after the flush comes from the target on
  const target = 7 * SR;
  await player.seek(7);
  out = await renderAsync(proc, 300);
  const idx = [...out.l].filter((v) => v !== 0).map((v) => decodeSample(v));
  assert.ok(idx.length > 5000);
  assert.ok(idx.every((s) => s.track === 'B' && s.n >= target), 'only samples at or after the seek target');
  assert.equal(idx[0].n, target, 'first audible sample is the target sample');
  for (let i = 1; i < 2000; i++) assert.equal(idx[i].n, idx[i - 1].n + 1, 'contiguous, nothing skipped or repeated');
});

// ---------------------------------------------------------------------------------------------------------------------------------
test('integrated: pause fades out in about 5 ms keeping the queue; resume continues at the queue head with position held', async () => {
  const env = await installPlayerEnv({ bridge: true });
  const player = new Player();
  await openOk(env, player, { serve: { track: 'A' } });
  const proc = node(env).proc;
  await renderAsync(proc, 50);
  const p0 = proc.pos;
  player.pause();
  assert.equal(player.state, 'paused');
  const after = await renderAsync(proc, 20);
  const nz = [...after.l].map((v, i) => [v, i]).filter(([v]) => v !== 0);
  const fadeSamples = nz.at(-1)[1] + 1;
  assert.ok(fadeSamples <= Math.ceil(0.005 * SR) + 2, `silent after ${fadeSamples} samples (5 ms = ${Math.ceil(0.005 * SR)})`);
  assert.ok(fadeSamples >= 100, 'it actually fades rather than cutting at the first sample');
  // the fade is monotonic: gain-scaled ramp ends below where it started
  const g = nz.map(([v, i]) => v / ((p0 + i) / (1 << 20)));   // output = sample * gain; the consumed samples are contiguous from p0
  assert.ok(g[0] > 0.97 && g.at(-1) < 0.03, `gain falls from ${g[0].toFixed(3)} to ${g.at(-1).toFixed(3)}`);
  assert.ok(g.every((x, i) => i === 0 || x <= g[i - 1] + 1e-6), 'monotonic fade');
  const pausedMsg = proc.port.posted.filter((m) => m.type === 'paused').at(-1);
  assert.ok(pausedMsg, 'output acknowledges the pause');
  assert.equal(player.pos, pausedMsg.pos, 'engine position equals the output position at the pause');
  assert.ok(pausedMsg.buffered > 0, 'the queue is kept');
  const flushesBefore = proc.port.posted.filter((m) => m.type === 'flushed').length;
  const held = player.pos;
  const silent = await renderAsync(proc, 100);
  assert.ok([...silent.l].every((v) => v === 0) && [...silent.r].every((v) => v === 0), 'silence while paused');
  assert.equal(player.pos, held, 'position held exactly');
  // resume
  await player.play();
  const res = await renderAsync(proc, 30);
  const first = [...res.l].findIndex((v) => v !== 0);
  assert.ok(first >= 0 && first < 4, 'sound returns at once');
  const at300 = decodeSample(res.l[first + 300]);
  assert.equal(at300.n, held + 300, 'continues exactly at the sample after the pause position');
  assert.equal(proc.port.posted.filter((m) => m.type === 'flushed').length, flushesBefore, 'no flush (queue kept) across pause/resume');
});

// ---------------------------------------------------------------------------------------------------------------------------------
test('seek keeps the play/pause mode, clamps to the track, and flushes with the target position', async () => {
  const env = await installPlayerEnv();
  const player = new Player();
  const w = await openOk(env, player);
  // while playing
  await player.seek(4.5);
  assert.equal(player.state, 'playing');
  let fl = posted(env, 'flush').at(-1);
  assert.equal(fl.position, Math.round(4.5 * SR));
  assert.equal(fl.epoch, player.epoch);
  assert.deepEqual(w.of('seek').at(-1), { type: 'seek', epoch: player.epoch, sample: Math.round(4.5 * SR) });
  assert.equal(player.position, 4.5);
  // while paused
  player.pause();
  await player.seek(2);
  assert.equal(player.state, 'paused');
  assert.equal(player.position, 2);
  // clamping
  await player.seek(-3);
  assert.equal(player.pos, 0);
  await player.seek(9999);
  assert.equal(player.pos, 441000);
  // skip() is relative to the displayed position
  await player.seek(3);
  await player.skip(-10);
  assert.equal(player.pos, 0);
});

test('integrated: seek while paused is silent, holds the target, and Play starts exactly there', async () => {
  const env = await installPlayerEnv({ bridge: true });
  const player = new Player();
  await openOk(env, player, { serve: { track: 'A' } });
  const proc = node(env).proc;
  await renderAsync(proc, 30);
  player.pause();
  await renderAsync(proc, 20);
  await player.seek(6);
  const silent = await renderAsync(proc, 60);
  assert.ok([...silent.l].every((v) => v === 0), 'no sound from a paused seek');
  assert.equal(player.state, 'paused');
  assert.equal(proc.pos, 6 * SR, 'output position is the target');
  await player.play();
  const out = await renderAsync(proc, 20);
  const first = [...out.l].findIndex((v) => v !== 0);
  assert.equal(decodeSample(out.l[first + 300]).n, 6 * SR + 300);
});

// ---------------------------------------------------------------------------------------------------------------------------------
test('integrated: end of track stops cleanly; Play again restarts from the beginning; a seek after the end stays paused', async () => {
  const env = await installPlayerEnv({ bridge: true });
  const player = new Player();
  const info = INFO({ totalSamples: 30000, duration: 30000 / SR });
  await openOk(env, player, { info, serve: { track: 'A', total: 30000 } });
  const proc = node(env).proc;
  const out = await renderAsync(proc, 400); // far more than 30000 samples
  assert.equal(player.state, 'ended');
  assert.equal(player.pos, 30000, 'position is the duration');
  const nz = [...out.l].map((v, i) => [v, i]).filter(([v]) => v !== 0);
  assert.equal(decodeSample(nz.at(-1)[0]).n, 29999, 'the very last sample was played');
  assert.ok([...out.l.slice(nz.at(-1)[1] + 1)].every((v) => v === 0), 'silence after the end');
  assert.equal(proc.port.posted.filter((m) => m.type === 'ended').length, 1, 'end reported once');
  // Play again
  await player.play();
  assert.equal(player.state, 'playing');
  assert.equal(posted(env, 'flush').at(-1).position, 0, 'restarts at 0');
  const again = await renderAsync(proc, 30);
  const first = [...again.l].findIndex((v) => v !== 0);
  assert.ok(first <= 1, 'sound starts immediately (sample 0 has value 0)');
  assert.equal(decodeSample(again.l[first + 400]).n, first + 400, 'audio is the beginning of the track, contiguous from sample 0');
  // run to the end again, then seek back: stays paused at the new position
  await renderAsync(proc, 400);
  assert.equal(player.state, 'ended');
  await player.seek(0.2);
  assert.equal(player.state, 'paused');
  assert.equal(player.position, 0.2);
  assert.equal(posted(env, 'pause').length > 0, true);
});

// ---------------------------------------------------------------------------------------------------------------------------------
test('the loudness overview runs in its own worker and never blocks or alters playback', async () => {
  const env = await installPlayerEnv();
  const player = new Player();
  const w = await openOk(env, player);
  const ov = env.workers.find((x) => x.url === '/overview-worker.js');
  assert.ok(ov && ov !== w, 'a separate worker');
  assert.deepEqual(ov.sent.map((m) => m.type), ['overview'], 'it only ever receives the one overview job');
  assert.equal(w.of('overview').length, 0, 'the decoder worker is not asked for the overview');
  // playback proceeds while the overview worker is completely silent
  assert.equal(player.state, 'playing');
  const epoch = player.epoch;
  w.emit({ type: 'chunk', epoch, start: 0, ...ramp('A', 0, CHUNK), done: false, concealed: 0 });
  await settle();
  assert.equal(posted(env, 'chunk').length, 1);
  assert.equal(player.overview, null);
  // progress and completion only update the overview
  const stateBefore = player.state, posBefore = player.pos;
  ov.emit({ type: 'progress', fraction: 0.4, rms: new Float32Array(480) });
  assert.equal(player.overview.fraction, 0.4);
  ov.emit({ type: 'done', fraction: 1, rms: new Float32Array(480) });
  assert.equal(player.snapshot().overview.fraction, 1);
  ov.emit({ type: 'failed', message: 'ignored' });
  assert.equal(player.state, stateBefore);
  assert.equal(player.pos, posBefore);
  assert.equal(player.error, null, 'an overview failure is not a playback error');
  // opening another file replaces the overview worker and drops the old overview
  await openOk(env, player, { name: 'second.mp3' });
  assert.equal(ov.terminated, true);
  assert.equal(player.overview, null);
});

test('opening a new file stops the previous decoder and makes the new one current (epoch bump, flush at 0)', async () => {
  const env = await installPlayerEnv();
  const player = new Player();
  const wA = await openOk(env, player, { name: 'A.mp3' });
  const e1 = player.epoch;
  const wB = await openOk(env, player, { name: 'B.mp3', info: INFO({ totalSamples: 88200, duration: 2 }) });
  assert.equal(wA.terminated, true);
  assert.notEqual(wA, wB);
  assert.equal(player.epoch, e1 + 1);
  assert.equal(player.fileName, 'B.mp3');
  assert.equal(player.total, 88200);
  assert.equal(posted(env, 'flush').at(-1).position, 0);
  assert.equal(posted(env, 'flush').at(-1).total, 88200);
  // late messages from the first worker can no longer affect anything
  wA.emit({ type: 'chunk', epoch: e1, start: 0, ...ramp('A', 0, CHUNK), done: false, concealed: 0 });
  assert.equal(posted(env, 'chunk').filter((c) => c.epoch === e1).length, 0);
  void FakeWorker; void autoServe; void newProcessor;
});

test('opening a file with a different sample rate re-creates the audio output at that rate', async () => {
  const env = await installPlayerEnv();
  const player = new Player();
  await openOk(env, player, { name: '44.mp3' });
  await openOk(env, player, { name: '48.mp3', info: INFO({ sampleRate: 48000 }) });
  assert.equal(env.contexts.length, 2);
  assert.equal(env.contexts[0].closed, true);
  assert.equal(env.contexts[1].sampleRate, 48000);
  assert.equal(player.sampleRate, 48000);
});

test('play() resumes a suspended AudioContext (autoplay policy) and tells the output to play', async () => {
  const env = await installPlayerEnv();
  const player = new Player();
  await openOk(env, player);
  assert.ok(env.contexts[0].resumeCalls >= 1);
  assert.equal(env.contexts[0].state, 'running');
  assert.ok(posted(env, 'play').length >= 1);
});
