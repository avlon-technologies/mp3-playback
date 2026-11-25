// Decoder unit tests. Run: node --test test/   (needs `python tools/make-testdata.py` for the generated MP3s)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { Mp3File, Mp3Error, decodeAll } from '../src/decoder/mp3file.js';

const dir = new URL('../testdata/generated/', import.meta.url);
const load = (name) => new Uint8Array(readFileSync(new URL(name, dir)));
const have = existsSync(new URL('stereo_44k_cbr128_joint.mp3', dir));
const t = have ? test : test.skip;

t('seeking is sample-exact against continuous decode (CBR joint stereo and VBR)', () => {
  for (const name of ['stereo_44k_cbr128_joint.mp3', 'stereo_44k_vbr_v2.mp3', 'mono_44k_cbr32.mp3', 'stereo_22k_cbr64.mp3']) {
    const bytes = load(name);
    const full = decodeAll(bytes);
    const file = full.file;
    for (const frac of [0.01, 0.2, 0.5, 0.77, 0.999]) {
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

t('trimmed length equals frames*spf minus LAME delay/padding', () => {
  const f = new Mp3File(load('stereo_44k_cbr128_joint.mp3'));
  assert.equal(f.totalSamples, 12 * 44100); // 12 s source, exact thanks to the LAME tag
});

t('non-MP3 data is rejected with a clear error', () => {
  assert.throws(() => new Mp3File(new TextEncoder().encode('hello, this is not audio at all')), (e) => e instanceof Mp3Error && e.code === 'not-mp3');
  assert.throws(() => new Mp3File(new Uint8Array(0)), (e) => e instanceof Mp3Error);
  const rnd = new Uint8Array(50000); let x = 12345; for (let i = 0; i < rnd.length; i++) { x = (x * 1103515245 + 12345) >>> 0; rnd[i] = x >>> 24; }
  assert.throws(() => new Mp3File(rnd), (e) => e instanceof Mp3Error);
});

t('corrupt frames are concealed and playback continues to the end', () => {
  const bytes = load('stereo_44k_cbr128_joint.mp3').slice();
  const ref = decodeAll(bytes);
  // damage the middle: overwrite 3 frames' worth of bytes with noise
  let x = 99; for (let i = 60000; i < 61300; i++) { x = (x * 1103515245 + 12345) >>> 0; bytes[i] = x >>> 24; }
  const dec = decodeAll(bytes);
  assert.ok(dec.channels[0].length >= ref.channels[0].length - 2 * 1152, 'length preserved');
  for (const ch of dec.channels) for (const v of ch) assert.ok(Number.isFinite(v));
  // the tail after the damage recovers to the exact reference
  const n = ref.channels[0].length, from = n - 44100;
  let maxd = 0; for (let i = from; i < n; i++) maxd = Math.max(maxd, Math.abs(dec.channels[0][i] - ref.channels[0][i]));
  assert.ok(maxd < 1e-4, 'recovers after the damaged region: ' + maxd);
});

t('truncated file plays what is there', () => {
  const bytes = load('stereo_44k_cbr128_joint.mp3');
  const dec = decodeAll(bytes.subarray(0, Math.floor(bytes.length / 2)));
  assert.ok(dec.file.duration > 4 && dec.file.duration < 8, 'duration ' + dec.file.duration);
});

t('Layer II is reported as unsupported', () => {
  // a minimal MPEG-1 Layer II header (0xFFFD9000 style) repeated: sync + layer II
  const b = new Uint8Array(2000); for (let i = 0; i < b.length; i += 4) { b[i] = 0xff; b[i + 1] = 0xfd; b[i + 2] = 0x90; b[i + 3] = 0x00; }
  assert.throws(() => new Mp3File(b), (e) => e instanceof Mp3Error && e.code === 'unsupported');
});

t('ID3v2 and ID3v1 tags are skipped and the title is read', () => {
  const f = new Mp3File(load('stereo_44k_cbr128_id3.mp3'));
  assert.equal(f.id3.title, 'Test Tone Piece');
  assert.equal(f.id3.artist, 'mp3-playback fixtures');
});
