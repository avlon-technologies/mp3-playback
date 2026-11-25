// Conformance test: our decoder's PCM matches the trusted reference decoder (ffmpeg mp3float) for every committed fixture, using the
// reference results stored in test/fixtures/reference-metrics.json (tools/make-reference-metrics.mjs). Works on a clean checkout, no ffmpeg.
// Acceptance threshold (docs/VERIFICATION.md): max abs error <= 2^-14 and SNR >= 90 dB; ISO 11172-4 full accuracy is the stretch goal.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeAll } from '../src/decoder/mp3file.js';

const ref = JSON.parse(readFileSync(new URL('./fixtures/reference-metrics.json', import.meta.url), 'utf8'));
const names = Object.keys(ref.fixtures);
const ISO_RMS = 2 ** -15 / Math.sqrt(12), ISO_MAX = 2 ** -14;

test('reference metrics exist for every fixture and record a passing comparison', () => {
  assert.ok(names.length >= 6);
  assert.match(ref.reference, /ffmpeg/i);
  for (const n of names) {
    const m = ref.fixtures[n].measured;
    assert.equal(m.lag, 0, n + ': aligned without lag');
    assert.ok(m.maxAbs <= ISO_MAX, `${n}: stored max abs ${m.maxAbs} within 2^-14`);
    assert.ok(m.rms < ISO_RMS, `${n}: stored RMS ${m.rms} within the ISO full-accuracy bound`);
    assert.ok(m.snrDb >= 90, `${n}: stored SNR ${m.snrDb}`);
    assert.ok(m.maxLsb16 <= 1, `${n}: 16-bit outputs differ by at most 1 LSB`);
  }
});

test('decoder output matches the stored ffmpeg reference for every fixture (head samples, per-block level, length)', () => {
  for (const name of names) {
    const r = ref.fixtures[name];
    const dec = decodeAll(new Uint8Array(readFileSync(new URL('./fixtures/' + name, import.meta.url))));
    assert.equal(dec.sampleRate, r.sampleRate);
    assert.equal(dec.channels.length, r.channels);
    assert.equal(dec.channels[0].length, r.samples, 'same gapless-trimmed length as the reference');
    for (let c = 0; c < r.channels; c++) {
      // first 1024 samples: within one 16-bit LSB of the reference, and within the ISO RMS scale of its 16-bit rounding
      let maxLsb = 0, se = 0;
      for (let i = 0; i < 1024; i++) {
        const ours = dec.channels[c][i];
        maxLsb = Math.max(maxLsb, Math.abs(Math.round(Math.max(-1, Math.min(32767 / 32768, ours)) * 32768) - r.head[c][i]));
        se += (ours - r.head[c][i] / 32768) ** 2;
      }
      assert.ok(maxLsb <= 1, `${name} ch${c}: head max 16-bit difference ${maxLsb}`);
      assert.ok(Math.sqrt(se / 1024) < ISO_RMS * 1.2, `${name} ch${c}: head RMS vs 16-bit reference ${Math.sqrt(se / 1024)}`);
      // every 2048-sample block: the signal level equals the reference level (catches wrong gain, missing/garbled blocks)
      const a = dec.channels[c];
      r.blockRms[c].forEach((want, b) => {
        let e = 0; for (let i = b * 2048; i < b * 2048 + 2048; i++) e += a[i] * a[i];
        const got = Math.sqrt(e / 2048);
        assert.ok(Math.abs(got - want) <= 2e-6 + want * 1e-5, `${name} ch${c} block ${b}: rms ${got} vs ${want}`);
      });
    }
  }
});
