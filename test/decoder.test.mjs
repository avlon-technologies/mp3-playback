// Decoder unit tests. Run: npm test  (node --test).  Self-contained: the tiny MP3 fixtures and one reference PCM live in test/fixtures
// (provenance in test/fixtures/MANIFEST.json, regenerate with `python tools/make-testdata.py --fixtures`). A missing fixture makes
// the test file FAIL (the readFileSync below throws); nothing is skipped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mp3File, Mp3Error, decodeAll } from '../src/decoder/mp3file.js';

const load = (name) => new Uint8Array(readFileSync(new URL('./fixtures/' + name, import.meta.url)));
const JOINT = load('fx_stereo_44k_cbr128_joint.mp3');
const VBR = load('fx_stereo_44k_vbr_v2.mp3');
const MONO32 = load('fx_mono_44k_cbr32.mp3');
const MPEG2 = load('fx_stereo_22k_cbr64.mp3');
const ID3 = load('fx_stereo_44k_cbr128_id3.mp3');
const MONO24 = load('fx_mono_24k_cbr32.mp3');
const MONO24_REF = readFileSync(new URL('./fixtures/fx_mono_24k_cbr32.ref.s16', import.meta.url));

test('fixtures are present and decodable', () => {
  for (const b of [JOINT, VBR, MONO32, MPEG2, ID3, MONO24]) assert.ok(b.length > 1000);
  assert.equal(MONO24_REF.length, 96000);
});

test('PCM equals the committed ffmpeg reference within one 16-bit LSB (MPEG-2, 24 kHz mono)', () => {
  const dec = decodeAll(MONO24);
  assert.equal(dec.sampleRate, 24000);
  assert.equal(dec.channels[0].length, 48000, 'gapless-trimmed length equals the reference length');
  const ref = new Int16Array(MONO24_REF.buffer, MONO24_REF.byteOffset, MONO24_REF.length / 2);
  let maxLsb = 0, sumSq = 0;
  for (let i = 0; i < ref.length; i++) {
    const ours = Math.round(Math.max(-1, Math.min(32767 / 32768, dec.channels[0][i])) * 32768);
    const d = Math.abs(ours - ref[i]); if (d > maxLsb) maxLsb = d; sumSq += (dec.channels[0][i] - ref[i] / 32768) ** 2;
  }
  const rms = Math.sqrt(sumSq / ref.length);
  assert.ok(maxLsb <= 1, 'max 16-bit difference ' + maxLsb);
  assert.ok(rms < 2 ** -15 / Math.sqrt(12) * 1.2, 'rms vs 16-bit reference ' + rms); // the reference itself carries 16-bit rounding noise
});

test('seeking is sample-exact against continuous decode (CBR joint stereo, VBR, mono 32 kbps, MPEG-2)', () => {
  for (const [name, bytes] of [['joint', JOINT], ['vbr', VBR], ['mono32', MONO32], ['mpeg2', MPEG2]]) {
    const full = decodeAll(bytes);
    const file = full.file;
    for (const frac of [0.01, 0.2, 0.5, 0.77, 0.97]) {
      const target = Math.floor(file.totalSamples * frac);
      const r = file.createReader();
      assert.equal(r.seek(target), target);
      const got = r.read(4);
      assert.equal(got.start, target);
      let maxd = 0;
      for (let c = 0; c < file.channels; c++) for (let i = 0; i < got.channels[c].length; i++) maxd = Math.max(maxd, Math.abs(got.channels[c][i] - full.channels[c][target + i]));
      assert.ok(maxd < 1e-7, `${name} @${frac}: max diff ${maxd}`);
    }
  }
});

test('trimmed length equals the source length thanks to the LAME gapless tag', () => {
  assert.equal(new Mp3File(JOINT).totalSamples, 3 * 44100);
});

test('non-MP3 data is rejected with a clear error', () => {
  assert.throws(() => new Mp3File(new TextEncoder().encode('hello, this is not audio at all')), (e) => e instanceof Mp3Error && e.code === 'not-mp3');
  assert.throws(() => new Mp3File(new Uint8Array(0)), (e) => e instanceof Mp3Error);
  const rnd = new Uint8Array(50000); let x = 12345; for (let i = 0; i < rnd.length; i++) { x = (x * 1103515245 + 12345) >>> 0; rnd[i] = x >>> 24; }
  assert.throws(() => new Mp3File(rnd), (e) => e instanceof Mp3Error);
});

test('corrupt frames are concealed and playback continues to the end', () => {
  const bytes = JOINT.slice();
  const ref = decodeAll(bytes);
  let x = 99; for (let i = 20000; i < 21300; i++) { x = (x * 1103515245 + 12345) >>> 0; bytes[i] = x >>> 24; } // noise over ~3 frames
  const dec = decodeAll(bytes);
  assert.ok(dec.channels[0].length >= ref.channels[0].length - 2 * 1152, 'length preserved');
  for (const ch of dec.channels) for (const v of ch) assert.ok(Number.isFinite(v));
  const n = ref.channels[0].length, from = n - 22050;
  let maxd = 0; for (let i = from; i < n; i++) maxd = Math.max(maxd, Math.abs(dec.channels[0][i] - ref.channels[0][i]));
  assert.ok(maxd < 1e-4, 'recovers after the damaged region: ' + maxd);
});

test('truncated file plays what is there and says it is cut off', () => {
  const dec = decodeAll(VBR.subarray(0, Math.floor(VBR.length / 2)));
  assert.ok(dec.file.duration > 1 && dec.file.duration < 2, 'duration ' + dec.file.duration);
  assert.equal(dec.file.truncated, true);
});

test('Layer II is reported as unsupported', () => {
  const b = new Uint8Array(2000); for (let i = 0; i < b.length; i += 4) { b[i] = 0xff; b[i + 1] = 0xfd; b[i + 2] = 0x90; b[i + 3] = 0x00; }
  assert.throws(() => new Mp3File(b), (e) => e instanceof Mp3Error && e.code === 'unsupported');
});

test('ID3v2 and ID3v1 tags are skipped and the title is read', () => {
  const f = new Mp3File(ID3);
  assert.equal(f.id3.title, 'Test Tone Piece');
  assert.equal(f.id3.artist, 'mp3-playback fixtures');
});
