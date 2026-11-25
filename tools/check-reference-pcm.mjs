// Is the committed reference PCM what it claims to be? Runs on a clean checkout, without ffmpeg and without src/.
// 1. every file matches its MANIFEST digest;
// 2. for every fixture, its own frame headers (read by a parser in this file, not src/) agree with the reference's shape: the channel
//    count, and the gapless length = audio frames x samples per frame - encoder delay - end padding (from the Info/Xing frame's LAME
//    tag). The channel modes of the audio frames are reported;
// 3. it agrees with reference evidence committed BEFORE it (c80076d), for every fixture that evidence covers: per fixture, the sample
//    count, the first 1024 samples per channel as int16 (`head`) and the RMS of every 2048-sample block (`blockRms`) in
//    reference-metrics.json, and, for fx_mono_24k_cbr32, the 16-bit reference fx_mono_24k_cbr32.ref.s16 byte for byte. Each comparison
//    rounds the way the tool that made the earlier evidence rounded: make-reference-metrics.mjs rounds half up (Math.round); ffmpeg's
//    pcm_s16le rounds half to even (lrintf) and clips. A fixture added after c80076d (fx_stereo_44k_cbr128_stereo) has no earlier
//    evidence: this says so instead of inventing any; its corroboration is the second decoder recorded in reference/README.md.
// Usage: node tools/check-reference-pcm.mjs   (exit 1 on any disagreement)
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const sha = (b) => createHash('sha256').update(b).digest('hex');
const man = JSON.parse(readFileSync('test/fixtures/reference/MANIFEST.json', 'utf8'));
const metrics = JSON.parse(readFileSync('test/fixtures/reference-metrics.json', 'utf8')).fixtures;
const evenRound = (x) => (Math.abs(x % 1) === 0.5 ? (Math.round(x) % 2 === 0 ? Math.round(x) : Math.round(x) - 1) : Math.round(x));
const s16ffmpeg = (v) => Math.max(-32768, Math.min(32767, evenRound(v * 32768)));
const q16 = (v) => Math.round(Math.max(-1, Math.min(32767 / 32768, v)) * 32768);
let bad = 0;
const fail = (m) => { bad++; console.log('FAIL', m); };

// MPEG audio Layer III frame headers and the LAME tag, independent of src/
const BR = { 1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
const MODE = ['stereo', 'joint', 'dual', 'mono'];
function shape(b) {
  let o = 0;
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) o = 10 + ((b[6] & 0x7f) << 21 | (b[7] & 0x7f) << 14 | (b[8] & 0x7f) << 7 | (b[9] & 0x7f)) + (b[5] & 0x10 ? 10 : 0);
  const fr = [];
  while (o + 4 <= b.length && b[o] === 0xff && (b[o + 1] & 0xe0) === 0xe0) {
    const v = (b[o + 1] >> 3) & 3, layer = (b[o + 1] >> 1) & 3, bri = b[o + 2] >> 4, sri = (b[o + 2] >> 2) & 3;
    if (v === 1 || layer !== 1 || bri === 0 || bri === 15 || sri === 3) break;
    const lsf = v !== 3, mode = b[o + 3] >> 6;
    fr.push({ o, mode, lsf, side: lsf ? (mode === 3 ? 9 : 17) : (mode === 3 ? 17 : 32) });
    o += Math.floor(((lsf ? 72000 : 144000) * BR[lsf ? 2 : 1][bri]) / SR[v][sri]) + ((b[o + 2] >> 1) & 1);
  }
  if (!fr.length) return null;
  const t = fr[0].o + 4 + fr[0].side, tag = String.fromCharCode(...b.subarray(t, t + 4));
  if (tag !== 'Info' && tag !== 'Xing') return null; // no tag: the gapless length is not stated in the file
  const l = t + 120; // LAME extension: 9-byte encoder string, ..., then 12 bits delay and 12 bits padding at +21
  const delay = (b[l + 21] << 4) | (b[l + 22] >> 4), padding = ((b[l + 22] & 15) << 8) | b[l + 23];
  const audio = fr.slice(1);
  const modes = {};
  for (const f of audio) modes[MODE[f.mode]] = (modes[MODE[f.mode]] || 0) + 1;
  return { channels: audio.every((f) => f.mode === 3) ? 1 : 2, samples: audio.length * (fr[0].lsf ? 576 : 1152) - delay - padding, modes };
}

for (const e of man.files) {
  const before = bad;
  const buf = readFileSync('test/fixtures/' + e.reference);
  const fix = readFileSync('test/fixtures/' + e.fixture);
  if (sha(buf) !== e.referenceSha256) fail(`${e.reference}: digest differs from MANIFEST`);
  if (sha(fix) !== e.fixtureSha256) fail(`${e.fixture}: fixture digest differs from MANIFEST`);
  const inter = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
  const s = shape(fix);
  if (!s) { fail(`${e.fixture}: no Layer III frames with an Info/Xing tag could be read`); continue; }
  const nch = s.channels, n = inter.length / nch;
  if (n !== s.samples) fail(`${e.fixture}: reference has ${n} samples per channel, the fixture's headers and LAME tag give ${s.samples}`);
  const modes = Object.entries(s.modes).map(([k, v]) => `${k} ${v}`).join(', ');
  const m = metrics[e.fixture];
  if (!m) {
    if (bad === before) console.log(`ok ${e.fixture}: ${n} samples x ${nch} ch, equal to its headers' gapless length; audio frames: ${modes}; no reference evidence predates this fixture (see reference/README.md)`);
    continue;
  }
  if (m.channels !== nch) fail(`${e.fixture}: headers give ${nch} channel(s), reference-metrics says ${m.channels}`);
  if (n !== m.samples) fail(`${e.fixture}: ${n} samples, reference-metrics says ${m.samples}`);
  let headDiff = 0, rmsRel = 0;
  for (let c = 0; c < nch; c++) {
    for (let i = 0; i < 1024; i++) if (q16(inter[i * nch + c]) !== m.head[c][i]) headDiff++;
    m.blockRms[c].forEach((want, b) => { let s = 0; for (let i = b * 2048; i < (b + 1) * 2048; i++) s += inter[i * nch + c] ** 2; const got = Math.sqrt(s / 2048); rmsRel = Math.max(rmsRel, want ? Math.abs(got - want) / want : Math.abs(got)); });
  }
  if (headDiff) fail(`${e.fixture}: ${headDiff} head samples differ`);
  if (rmsRel > 1e-6) fail(`${e.fixture}: blockRms differs by ${rmsRel}`);
  let s16 = '';
  if (e.fixture === 'fx_mono_24k_cbr32.mp3') {
    const old = readFileSync('test/fixtures/fx_mono_24k_cbr32.ref.s16');
    const o = new Int16Array(old.buffer, old.byteOffset, old.length / 2);
    let d = o.length === n ? 0 : Infinity; for (let i = 0; i < Math.min(n, o.length); i++) if (s16ffmpeg(inter[i]) !== o[i]) d++;
    if (d) fail(`${e.fixture}: ${d} samples differ from fx_mono_24k_cbr32.ref.s16`); else s16 = ', equals .ref.s16 (16-bit)';
  }
  if (bad === before) console.log(`ok ${e.fixture}: ${n} samples x ${nch} ch, equal to its headers' gapless length; audio frames: ${modes}; head ${1024 * nch}/${1024 * nch} equal; blockRms max rel diff ${rmsRel.toExponential(1)}${s16}`);
}
console.log(bad ? `${bad} disagreement(s)` : 'reference PCM agrees with MANIFEST, with each fixture\'s own headers, and with the reference evidence committed before it where that evidence exists');
process.exit(bad ? 1 : 0);
