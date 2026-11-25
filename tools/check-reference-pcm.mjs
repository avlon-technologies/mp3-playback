// Is the committed reference PCM what it claims to be? Runs on a clean checkout, without ffmpeg and without src/.
// 1. every file matches its MANIFEST digest;
// 2. it agrees with reference evidence committed BEFORE it (c80076d): per fixture, the sample count, the first 1024 samples per channel
//    as int16 (`head`) and the RMS of every 2048-sample block (`blockRms`) in reference-metrics.json, and, for fx_mono_24k_cbr32, the
//    16-bit reference fx_mono_24k_cbr32.ref.s16 byte for byte. Each comparison rounds the way the tool that made the earlier evidence
//    rounded: make-reference-metrics.mjs rounds half up (Math.round); ffmpeg's pcm_s16le rounds half to even (lrintf) and clips.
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
for (const e of man.files) {
  const buf = readFileSync('test/fixtures/' + e.reference);
  if (sha(buf) !== e.referenceSha256) fail(`${e.reference}: digest differs from MANIFEST`);
  if (sha(readFileSync('test/fixtures/' + e.fixture)) !== e.fixtureSha256) fail(`${e.fixture}: fixture digest differs from MANIFEST`);
  const m = metrics[e.fixture];
  const inter = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
  const nch = m.channels, n = inter.length / nch;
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
  console.log(`ok ${e.fixture}: ${n} samples x ${nch} ch; head ${1024 * nch}/${1024 * nch} equal; blockRms max rel diff ${rmsRel.toExponential(1)}${s16}`);
}
console.log(bad ? `${bad} disagreement(s)` : 'reference PCM agrees with MANIFEST and with the reference evidence committed before it');
process.exit(bad ? 1 : 0);
