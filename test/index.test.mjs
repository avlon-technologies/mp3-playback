// Conformance tests for the up-front frame index (Mp3File / scanFile): built before any decoding, exact for CBR and VBR,
// resynchronises over garbage, keeps the timeline across damaged bytes, and drives frame-exact seek start points.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mp3File, Mp3Error } from '../src/decoder/mp3file.js';
import { Mp3Decoder } from '../src/decoder/decoder.js';
import { scanFile, parseLayer3Header, id3v2Length } from '../src/decoder/header.js';

const load = (n) => new Uint8Array(readFileSync(new URL('./fixtures/' + n, import.meta.url)));
const JOINT = load('fx_stereo_44k_cbr128_joint.mp3');
const VBR = load('fx_stereo_44k_vbr_v2.mp3');
const ID3 = load('fx_stereo_44k_cbr128_id3.mp3');
const cat = (...parts) => { const n = parts.reduce((a, p) => a + p.length, 0); const o = new Uint8Array(n); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o; };
const noise = (n, seed = 7) => { const o = new Uint8Array(n); let x = seed; for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) >>> 0; o[i] = (x >>> 24) % 0xe0; } return o; }; // never 0xFF: no accidental sync

test('the frame index is complete before any audio is decoded', () => {
  let decoded = 0;
  const orig = Mp3Decoder.prototype.decodeFrame;
  Mp3Decoder.prototype.decodeFrame = function (...a) { decoded++; return orig.apply(this, a); };
  try {
    for (const bytes of [JOINT, VBR]) {
      const f = new Mp3File(bytes);
      assert.equal(decoded, 0, 'constructing the file decodes nothing');
      assert.equal(f.index.offsets.length, f.frameCount);
      assert.equal(f.index.sizes.length, f.frameCount);
      assert.equal(f.index.mdbs.length, f.frameCount);
      assert.ok(f.frameCount > 100);
      // the Xing/Info header states the frame count: the scan found every frame
      assert.equal(f.frameCount, f.vbrHeader.frames);
    }
  } finally { Mp3Decoder.prototype.decodeFrame = orig; }
});

test('index entries are contiguous valid frames with their main_data_begin (CBR and VBR)', () => {
  for (const bytes of [JOINT, VBR]) {
    const { offsets, sizes, mdbs, header } = new Mp3File(bytes).index;
    for (let i = 0; i < offsets.length; i++) {
      const h = parseLayer3Header(bytes, offsets[i]);
      assert.ok(h, 'valid header at ' + offsets[i]);
      assert.equal(h.frameSize, sizes[i]);
      if (i) assert.equal(offsets[i], offsets[i - 1] + sizes[i - 1], 'contiguous');
      const p = offsets[i] + 4 + (h.hasCrc ? 2 : 0);
      assert.equal(mdbs[i], (bytes[p] << 1) | (bytes[p + 1] >> 7));
    }
    void header;
  }
  const v = new Mp3File(VBR);
  assert.ok(new Set(Array.from(v.index.sizes)).size > 3, 'VBR file has varying frame sizes');
});

test('seek start: a target sample maps to its frame and decoding starts early enough for the bit reservoir and filterbank', () => {
  const f = new Mp3File(JOINT);
  for (const s of [0, 1, 1151, 1152 - f.skipStart, 50000, f.totalSamples - 1, f.totalSamples + 5000]) {
    const fr = f.frameForSample(s);
    const raw = Math.min(f.totalSamples, s) + f.skipStart;
    assert.equal(fr, Math.min(f.frameCount - 1, Math.floor(raw / f.samplesPerFrame)));
    const start = f.warmupStart(fr);
    assert.ok(start <= fr);
    if (fr >= 3) {
      assert.ok(fr - start >= 3, 'at least 3 warm-up frames');
      let bytesBack = 0; for (let k = start; k < fr; k++) bytesBack += f.index.sizes[k] - 36;
      assert.ok(bytesBack >= 1022 || start === 0, 'at least 1022 bytes of main data (2 x the largest main_data_begin)');
    }
  }
});

test('scanFile skips an ID3v2 header and an ID3v1 trailer', () => {
  assert.ok(id3v2Length(ID3) > 10);
  const s = scanFile(ID3);
  assert.ok(s.offsets[0] >= id3v2Length(ID3));
  const lastEnd = s.offsets.at(-1) + s.sizes.at(-1);
  assert.equal(ID3.length - lastEnd, 128, 'the 128-byte ID3v1 tag is not treated as audio');
});

test('scanFile resynchronises over leading garbage and trailing garbage', () => {
  const base = scanFile(JOINT);
  const junkHead = noise(3000), junkTail = noise(700, 9);
  const s = scanFile(cat(junkHead, JOINT, junkTail));
  assert.equal(s.offsets.length, base.offsets.length, 'every frame found, no ghosts, nothing invented');
  assert.equal(s.offsets[0], base.offsets[0] + junkHead.length);
  assert.ok(s.skippedBytes >= junkHead.length);
});

test('bytes lost in the middle keep the timeline: silent placeholder frames of size 0 fill the gap', () => {
  const base = scanFile(JOINT);
  const cut = base.offsets[60];
  // construct precisely: remove frames 60,61,62 and put noise of the same length in their place
  const end = base.offsets[63];
  const bytes = cat(JOINT.subarray(0, cut), noise(end - cut), JOINT.subarray(end));
  const s = scanFile(bytes);
  const ghosts = Array.from(s.sizes).filter((x) => x === 0).length;
  assert.equal(ghosts, 3, 'three frames of audio were lost -> three placeholders');
  assert.equal(s.offsets.length, base.offsets.length, 'same number of timeline slots as the intact file');
  assert.equal(s.offsets[64 + 0] - s.offsets[63], base.offsets[64] - base.offsets[63], 'frames after the gap keep their spacing');
  const f = new Mp3File(bytes);
  assert.equal(f.totalSamples, new Mp3File(JOINT).totalSamples, 'duration unchanged');
  assert.equal(f.concealedFrames, 3);
});

test('isolated sync-looking bytes are not accepted as frames', () => {
  const fake = new Uint8Array(4000); for (let i = 0; i < fake.length; i += 37) { fake[i] = 0xff; fake[i + 1] = 0xfb; fake[i + 2] = 0x90; fake[i + 3] = 0x00; }
  assert.throws(() => scanFile(fake), (e) => e instanceof Mp3Error);
  const s = scanFile(cat(fake, JOINT));
  assert.equal(s.offsets.length, scanFile(JOINT).offsets.length, 'only the real, chained frames are indexed');
});

test('a file with no usable audio is refused with a typed error and a human message', () => {
  for (const [bytes, code] of [[new Uint8Array(0), 'not-mp3'], [noise(5000), 'not-mp3']]) {
    assert.throws(() => new Mp3File(bytes), (e) => e instanceof Mp3Error && e.code === code && e.message.length > 10);
  }
});
