// Tests for the spectrum analyzer: our own FFT and band grouping (web/spectrum.js), the output tap's analysis window
// (web/pcm-worklet.js, loaded unmodified with stub worklet globals) and Player.spectrum() (web/player.js). Display only:
// the analyzer must never change what is played or the transport state.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Player } from '../web/player.js';
import { SPECTRUM_SIZE, DB_FLOOR, BAND_COUNT, spectrumDb, bandEdges, bandLevels } from '../web/spectrum.js';
import { readFileSync } from 'node:fs';
import { installPlayerEnv, installWorkletEnv, newProcessor, openOk } from './helpers/env.mjs';

const SR = 44100;
const N = SPECTRUM_SIZE;
const sine = (hz, n, amp = 1) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin(2 * Math.PI * hz * i / SR));
const peakBin = (db) => db.reduce((best, v, k) => (v > db[best] ? k : best), 0);
const send = (p, m) => p.port.onmessage({ data: m });

await installWorkletEnv(SR);

test('FFT: a sine shows up at its own frequency, at its level in dBFS', () => {
  const k = 100, hz = (k * SR) / N;              // centred on bin 100 (about 1077 Hz)
  const db = spectrumDb(sine(hz, N, 1));
  assert.equal(db.length, N / 2);
  assert.equal(peakBin(db), k);
  assert.ok(Math.abs(db[k]) < 0.01, `full scale reads 0 dB (got ${db[k]})`);
  assert.ok(Math.abs(spectrumDb(sine(hz, N, 0.1))[k] + 20) < 0.01, 'a tenth of full scale reads -20 dB');
  assert.ok(db[k + 10] < -60, 'far bins stay low');
  assert.equal(peakBin(spectrumDb(sine(60, N))), Math.round((60 * N) / SR), 'low bass lands in the right bin');
});

test('FFT: silence reads the floor and nothing is non-finite', () => {
  const db = spectrumDb(new Float32Array(N));
  assert.ok([...db].every((v) => v === DB_FLOOR));
});

test('bands: log-spaced from 20 Hz to 20 kHz; a tone lights its own band and leaves distant bands at the floor', () => {
  const edges = bandEdges();
  assert.equal(edges.length, BAND_COUNT + 1);
  assert.ok(Math.abs(edges[0] - 20) < 1e-9 && Math.abs(edges.at(-1) - 20000) < 1e-6);
  for (const hz of [40, 440, 3000, 12000]) {
    const levels = bandLevels(spectrumDb(sine(hz, N, 0.5)), SR, edges);
    const b = edges.findIndex((e, i) => hz >= e && hz < edges[i + 1]);
    assert.equal(levels.indexOf(Math.max(...levels)), b, `${hz} Hz is loudest in its own band`);
    assert.ok(levels[b] > -8, `${hz} Hz near its level (${levels[b].toFixed(1)} dB)`);
    for (let i = 0; i < levels.length; i++) if (Math.abs(i - b) > 4) assert.ok(levels[i] < -60, `${hz} Hz: band ${i} stays low`);
  }
});

test('bands above what the sample rate can carry read the floor', () => {
  const rate = 22050, edges = bandEdges();
  const levels = bandLevels(spectrumDb(sine(1000, N)), rate, edges);
  edges.forEach((e, i) => { if (i < BAND_COUNT && e >= rate / 2) assert.equal(levels[i], DB_FLOOR); });
});

test('output tap: still transparent, and on request sends the most recent samples it passed, oldest first, as a mono mix', () => {
  const t = newProcessor('output-tap');
  for (let q = 0; q < 40; q++) {
    const l = Float32Array.from({ length: 128 }, (_, i) => (q * 128 + i) / 1e5), r = l.map((v) => v * 3);
    const out = [[new Float32Array(128), new Float32Array(128)]];
    t.process([[l, r]], out);
    assert.deepEqual([...out[0][0]], [...l]); assert.deepEqual([...out[0][1]], [...r]);
  }
  send(t, { type: 'peek' });
  const w = t.port.posted.find((m) => m.type === 'window');
  assert.equal(w.samples.length, N);
  assert.equal(w.sampleRate, SR);
  const total = 40 * 128;
  for (const i of [0, 1, N / 2, N - 1]) {
    const s = total - N + i;
    assert.ok(Math.abs(w.samples[i] - ((s / 1e5) * 4) / 2) < 1e-6, `sample ${i} is (L + R) / 2 of output sample ${s}`);
  }
  assert.equal(t.port.posted.filter((m) => m.type === 'window').length, 1, 'nothing is sent unless asked');
});

test('Player.spectrum: null before there is output; then the tap window analysed, with the volume added back; never touches playback', async () => {
  const env = await installPlayerEnv();
  const player = new Player();
  assert.equal(player.spectrum(), null, 'no audio graph yet');
  await openOk(env, player);
  const tap = env.contexts.at(-1).nodes.find((x) => x.name === 'output-tap');
  const pcm = env.contexts.at(-1).nodes.find((x) => x.name === 'pcm-player');
  assert.doesNotMatch(readFileSync(new URL('../web/player.js', import.meta.url), 'utf8'), /createAnalyser|AnalyserNode/, 'no platform analysis node');
  const others = () => pcm.port.posted.filter((m) => m.type !== 'volume').length;
  const before = { state: player.state, epoch: player.epoch, position: player.position, posted: others() };
  assert.equal(player.spectrum(), null, 'no window received yet');
  assert.deepEqual(tap.port.posted.filter((m) => m.type === 'peek').length, 1, 'it asked the tap for one');
  const k = 100, hz = (k * SR) / N;
  tap.port.onmessage({ data: { type: 'window', samples: sine(hz, N, 0.25), sampleRate: SR } });
  const full = player.spectrum();
  assert.equal(full.sampleRate, SR);
  assert.equal(full.db.length, N / 2);
  assert.ok(Math.abs(full.db[k] - 20 * Math.log10(0.25)) < 0.01);
  player.setVolume(0.5); // output gain 0.25: the same tap window now reads 12 dB louder, as if the volume were full
  assert.ok(Math.abs(player.spectrum().db[k] - (20 * Math.log10(0.25) + 12.0412)) < 0.01);
  assert.deepEqual({ state: player.state, epoch: player.epoch, position: player.position, posted: others() }, before, 'nothing sent to the output but the volume');
});
