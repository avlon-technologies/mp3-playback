// Tests for the equalizer: the presets and request resolution (web/equalizer.js), the filters in the output processor
// (web/pcm-worklet.js, loaded unmodified with stub worklet globals) and the Player's setEqualizer request (web/player.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Player } from '../web/player.js';
import { EQ_BANDS, EQ_PRESETS, EQ_MAX_DB, resolveEqualizer } from '../web/equalizer.js';
import { installPlayerEnv, installWorkletEnv, newProcessor, render, ramp, decodeSample, openOk } from './helpers/env.mjs';

const SR = 44100;
const FLAT = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const send = (p, m) => p.port.onmessage({ data: m });
const band = (i, db) => FLAT.map((_, k) => (k === i ? db : 0));
const sine = (hz, n, amp = 0.1, rate = SR) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin(2 * Math.PI * hz * i / rate));
const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
const db = (x) => 20 * Math.log10(x);

await installWorkletEnv(SR);

/** Play `hz` through a processor with `gains` and return the settled output level relative to the input, in dB. */
function levelDb(gains, hz, { rate = SR, mono = false } = {}) {
  globalThis.sampleRate = rate;
  try {
    const p = newProcessor(); const n = 128 * 400; const x = sine(hz, n, 0.1, rate);
    send(p, { type: 'flush', epoch: 1, position: 0, total: n });
    send(p, { type: 'eq', gains });
    send(p, { type: 'chunk', epoch: 1, start: 0, l: x, r: mono ? null : x.slice() });
    send(p, { type: 'play' });
    const out = render(p, 400);
    assert.ok([...out.l].every(Number.isFinite), 'output is finite');
    assert.deepEqual([...out.l.slice(-64)], [...out.r.slice(-64)], 'both channels get the same treatment');
    return db(rms(out.l.slice(n / 2)) / rms(x.slice(n / 2)));
  } finally { globalThis.sampleRate = SR; }
}

test('presets: ten bands each, within range, with the named ones present; Flat is all zeros', () => {
  assert.equal(EQ_BANDS.length, 10);
  for (const p of EQ_PRESETS) {
    assert.equal(p.gains.length, 10, p.id);
    assert.ok(p.gains.every((g) => Math.abs(g) <= EQ_MAX_DB), p.id);
  }
  const ids = EQ_PRESETS.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  for (const id of ['flat', 'soft-rock', 'rock', 'classical', 'pop', 'jazz']) assert.ok(ids.includes(id), id);
  assert.deepEqual(EQ_PRESETS[0].gains, FLAT);
  const sets = EQ_PRESETS.map((p) => p.gains.join());
  assert.equal(new Set(sets).size, sets.length, 'no two presets are the same curve');
});

test('resolveEqualizer: presets by id, gains named when they equal a preset, otherwise custom; bad input falls back safely', () => {
  assert.deepEqual(resolveEqualizer(), { preset: 'flat', gains: FLAT });
  const rock = EQ_PRESETS.find((p) => p.id === 'rock').gains;
  assert.deepEqual(resolveEqualizer({ preset: 'rock' }), { preset: 'rock', gains: rock });
  assert.notEqual(resolveEqualizer({ preset: 'rock' }).gains, rock, 'a copy: the preset table cannot be changed through it');
  assert.deepEqual(resolveEqualizer({ gains: rock }).preset, 'rock');
  assert.deepEqual(resolveEqualizer({ gains: band(2, 4) }), { preset: 'custom', gains: band(2, 4) });
  assert.deepEqual(resolveEqualizer({ preset: 'no-such' }), { preset: 'flat', gains: FLAT });
  assert.deepEqual(resolveEqualizer({ gains: [1, 2] }), { preset: 'flat', gains: FLAT }, 'wrong length');
  assert.deepEqual(resolveEqualizer({ gains: [99, -99, 'x', NaN, 0, 0, 0, 0, 0, 0] }).gains, [12, -12, 0, 0, 0, 0, 0, 0, 0, 0], 'clamped');
});

test('flat is an exact bypass: the output is the queued samples, bit for bit', () => {
  const p = newProcessor();
  send(p, { type: 'flush', epoch: 1, position: 0, total: 100000 });
  send(p, { type: 'eq', gains: FLAT });
  const d = ramp('A', 0, 4000); send(p, { type: 'chunk', epoch: 1, start: 0, l: d.l, r: d.r });
  send(p, { type: 'play' });
  const out = render(p, 8);
  for (let i = 300; i < 1024; i++) assert.equal(decodeSample(out.l[i]).n, i);
});

test('a band cut lowers its own frequency by the set amount and leaves distant frequencies alone', () => {
  const at = levelDb(band(5, -6), 1000), far = levelDb(band(5, -6), 62.5), high = levelDb(band(5, -6), 8000);
  assert.ok(Math.abs(at + 6) < 0.3, `1 kHz: ${at.toFixed(2)} dB`);
  assert.ok(Math.abs(far) < 0.3, `62.5 Hz: ${far.toFixed(2)} dB`);
  assert.ok(Math.abs(high) < 0.3, `8 kHz: ${high.toFixed(2)} dB`);
});

test('a band boost raises its frequency relative to the rest, with headroom so that nothing exceeds unity gain', () => {
  const at = levelDb(band(5, 6), 1000), far = levelDb(band(5, 6), 62.5);
  assert.ok(Math.abs((at - far) - 6) < 0.3, `1 kHz is ${(at - far).toFixed(2)} dB above 62.5 Hz`);
  assert.ok(at <= 0.05 && at > -0.5, `boosted band sits at unity: ${at.toFixed(2)} dB`);
  // every preset: no frequency is amplified above the input level
  for (const p of EQ_PRESETS) for (const f of EQ_BANDS.slice(0, 9)) {
    const l = levelDb(p.gains, f);
    assert.ok(l <= 0.1, `${p.id} at ${f} Hz: ${l.toFixed(2)} dB`);
  }
});

test('presets shape the sound as designed: bass boost lifts lows over highs, classical rolls off the top', () => {
  const g = (id) => EQ_PRESETS.find((p) => p.id === id).gains;
  assert.ok(levelDb(g('bass-boost'), 62.5) - levelDb(g('bass-boost'), 8000) > 4);
  assert.ok(levelDb(g('classical'), 250) - levelDb(g('classical'), 8000) > 2);
  assert.ok(levelDb(g('soft-rock'), 62.5) - levelDb(g('soft-rock'), 1000) > 3);
});

test('a mono track is filtered and played on both channels', () => {
  const l = levelDb(band(5, -6), 1000, { mono: true });
  assert.ok(Math.abs(l + 6) < 0.3, `${l.toFixed(2)} dB`);
});

test('bands above what a low sample rate can carry are left out instead of misbehaving', () => {
  // 16 kHz file: the 8 kHz and 16 kHz bands are at or above Nyquist
  const l = levelDb([0, 0, 0, 0, 0, 0, 0, 0, 12, 12], 1000, { rate: 16000 });
  assert.ok(Math.abs(l) < 0.01, `untouched: ${l.toFixed(3)} dB`);
  const cut = levelDb(band(5, -6), 1000, { rate: 16000 });
  assert.ok(Math.abs(cut + 6) < 0.3, `usable bands still work: ${cut.toFixed(2)} dB`);
});

test('changing the setting during playback glides (no jump), never disturbs the position, and returning to flat is exact again', () => {
  const p = newProcessor(); const n = 128 * 300; const x = sine(1000, n, 0.5);
  send(p, { type: 'flush', epoch: 1, position: 0, total: n });
  send(p, { type: 'chunk', epoch: 1, start: 0, l: x, r: x.slice() });
  send(p, { type: 'play' });
  render(p, 50);
  send(p, { type: 'eq', gains: band(5, -12) });
  const a = render(p, 50);
  assert.equal(p.pos, 100 * 128, 'position counts samples consumed, with the equalizer on');
  let jump = 0; for (let i = 1; i < a.l.length; i++) jump = Math.max(jump, Math.abs(a.l[i] - a.l[i - 1]));
  assert.ok(jump < 0.5 * 2 * Math.PI * 1000 / SR * 1.5, `largest sample-to-sample step ${jump.toFixed(4)} stays near the tone's own slope`);
  assert.ok(Math.abs(db(rms(a.l.slice(-2048)) / rms(x.slice(0, 2048))) + 12) < 0.3, 'settled at -12 dB');
  send(p, { type: 'eq', gains: FLAT });
  render(p, 50);
  const b = render(p, 10);
  assert.deepEqual([...b.l], [...x.slice(150 * 128, 160 * 128)], 'flat again: bit-exact pass-through');
  assert.equal(p.pos, 160 * 128);
});

test('volume: full volume is bit-exact, a lower setting scales the output and glides, and the position is unaffected', () => {
  const p = newProcessor(); const n = 128 * 200; const x = sine(1000, n, 0.5);
  send(p, { type: 'flush', epoch: 1, position: 0, total: n });
  send(p, { type: 'volume', gain: 1 });
  send(p, { type: 'chunk', epoch: 1, start: 0, l: x, r: x.slice() });
  send(p, { type: 'play' });
  const a = render(p, 20);
  assert.deepEqual([...a.l.slice(1024)], [...x.slice(1024, 20 * 128)], 'gain 1: untouched');
  send(p, { type: 'volume', gain: 0.25 });
  const b = render(p, 40);
  let jump = 0; for (let i = 1; i < b.l.length; i++) jump = Math.max(jump, Math.abs(b.l[i] - b.l[i - 1]));
  assert.ok(jump < 0.5 * 2 * Math.PI * 1000 / SR * 1.2, 'no step in the waveform when the volume changes');
  assert.ok(Math.abs(rms(b.l.slice(-1024)) / rms(x.slice(0, 1024)) - 0.25) < 0.005, 'settled at a quarter');
  send(p, { type: 'volume', gain: 0 });
  render(p, 20);
  assert.ok([...render(p, 5).l].every((v) => v === 0), 'zero is silent');
  assert.equal(p.pos, 85 * 128, 'playback keeps advancing at any volume');
  send(p, { type: 'volume', gain: 7 }); render(p, 20);
  assert.equal(p.vol, 1, 'clamped to full');
});

test('Player.setVolume: clamps, sends the squared gain to the output, shows in the snapshot, leaves transport alone', async () => {
  const env = await installPlayerEnv();
  const player = new Player();
  assert.equal(player.snapshot().volume, 1);
  player.setVolume(0.5);
  await openOk(env, player);
  const node = env.contexts.at(-1).nodes.find((x) => x.name === 'pcm-player');
  const vols = () => node.port.posted.filter((m) => m.type === 'volume').map((m) => m.gain);
  assert.deepEqual(vols(), [0.25], 'a new output starts with the current volume');
  const before = { state: player.state, epoch: player.epoch, others: node.port.posted.filter((m) => m.type !== 'volume').length };
  player.setVolume(2); assert.equal(player.snapshot().volume, 1);
  player.setVolume(-1); assert.equal(player.snapshot().volume, 0);
  player.setVolume('x'); assert.equal(player.snapshot().volume, 1);
  assert.deepEqual(vols(), [0.25, 1, 0, 1]);
  assert.deepEqual({ state: player.state, epoch: player.epoch, others: node.port.posted.filter((m) => m.type !== 'volume').length }, before);
});

test('Player.setEqualizer: sends the gains to the output, shows them in the snapshot, and leaves transport alone', async () => {
  const env = await installPlayerEnv();
  const player = new Player();
  assert.deepEqual(player.snapshot().eq, { preset: 'flat', gains: FLAT });
  let changes = 0; player.addEventListener('change', () => changes++);
  player.setEqualizer({ preset: 'soft-rock' });               // before any track: remembered, no output yet
  assert.equal(player.snapshot().eq.preset, 'soft-rock');
  assert.equal(changes, 1);
  await openOk(env, player);
  const node = env.contexts.at(-1).nodes.find((x) => x.name === 'pcm-player');
  const eqMsgs = () => node.port.posted.filter((m) => m.type === 'eq');
  const soft = EQ_PRESETS.find((p) => p.id === 'soft-rock').gains;
  assert.deepEqual(eqMsgs().map((m) => m.gains), [soft], 'a new output starts with the current setting');
  const before = { state: player.state, epoch: player.epoch, pos: player.pos, others: node.port.posted.filter((m) => m.type !== 'eq').length };
  player.setEqualizer({ gains: band(0, 5) });
  assert.deepEqual(eqMsgs().at(-1).gains, band(0, 5));
  assert.deepEqual(player.snapshot().eq, { preset: 'custom', gains: band(0, 5) });
  assert.deepEqual({ state: player.state, epoch: player.epoch, pos: player.pos, others: node.port.posted.filter((m) => m.type !== 'eq').length }, before, 'no play/pause/flush');
  // the snapshot is a copy: changing it does not change the Player's setting
  player.snapshot().eq.gains[0] = 99;
  assert.equal(player.snapshot().eq.gains[0], 5);
});
