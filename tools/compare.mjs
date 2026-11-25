// Compare our decoder's PCM against a reference decoder (ffmpeg, TEST-ONLY) for one or more MP3 files.
// Usage: node tools/compare.mjs [--json out.json] [--ffmpeg path] file.mp3 ...
// Reference: ffmpeg `-c:a mp3float` -> 32-bit float PCM at the file's native rate/channels (no resampling).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { basename } from 'node:path';
import { decodeAll } from '../src/decoder/mp3file.js';

const args = process.argv.slice(2);
let ffmpeg = '.tools/ffmpeg.exe', jsonOut = null;
const files = [];
const config = JSON.parse(readFileSync(new URL('./compare-config.json', import.meta.url), 'utf8'));
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--ffmpeg') ffmpeg = args[++i];
  else if (args[i] === '--json') jsonOut = args[++i];
  else files.push(args[i]);
}

export const ISO_RMS = Math.pow(2, -15) / Math.sqrt(12); // ISO/IEC 11172-4 full accuracy, relative to full scale
export const ISO_MAX = Math.pow(2, -14);
// Our justified acceptance threshold ("matches"): SNR >= 90 dB and max abs <= 2^-14 FS... see docs/VERIFICATION.md
export const ACCEPT_SNR_DB = 90;

function refDecode(path, channels) {
  const r = spawnSync(ffmpeg, ['-v', 'error', '-c:a', 'mp3float', '-f', 'mp3', '-i', path, '-ac', String(channels), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error('reference decode failed: ' + r.stderr);
  const f = new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.length));
  const n = Math.floor(f.length / channels);
  return Array.from({ length: channels }, (_, c) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = f[i * channels + c]; return a; });
}

function bestLag(a, b) {
  // find lag L such that a[i + L] ~ b[i]; search +-3000 using a loud window of b
  let bestStart = 0, bestE = 0;
  for (let s = 0; s + 2048 < b.length && s < 200000; s += 1024) {
    let e = 0; for (let i = 0; i < 2048; i++) e += b[s + i] * b[s + i];
    if (e > bestE) { bestE = e; bestStart = s; }
  }
  // Alignment: lag 0 is the expected alignment (decoder delay is handled by gapless trimming on both sides).
  // A different lag is only accepted if it explains the signal far better, so a wrong decode cannot hide behind a lag.
  const errAt = (L) => {
    let err = 0;
    for (let i = 0; i < 2048; i++) { const av = a[bestStart + i + L]; if (av === undefined) return Infinity; const d = av - b[bestStart + i]; err += d * d; }
    return err;
  };
  const err0 = errAt(0);
  let best = 0, bestErr = err0;
  if (err0 > 1e-9) {
    for (let L = -5000; L <= 5000; L++) { const e = errAt(L); if (e < bestErr * 0.05) { bestErr = e; best = L; } }
  }
  return best;
}

export function comparePcm(ours, ref, skip = []) {
  const nch = ours.length;
  const lag = bestLag(ours[0], ref[0]);
  // our[i + lag] vs ref[i]
  const lo = Math.max(0, -lag), hi = Math.min(ref[0].length, ours[0].length - lag);
  let sumD2 = 0, sumR2 = 0, maxAbs = 0, n = 0, maxLsb = 0, lsbBad = 0;
  for (let c = 0; c < nch; c++) {
    const a = ours[c], r = ref[c];
    for (let i = lo; i < hi; i++) {
      if (skip.some(([x, y]) => i >= x && i < y)) continue;
      const d = a[i + lag] - r[i];
      sumD2 += d * d; sumR2 += r[i] * r[i]; n++;
      const ad = Math.abs(d); if (ad > maxAbs) maxAbs = ad;
      const q = Math.round(Math.max(-1, Math.min(0.999969, a[i + lag])) * 32768) - Math.round(Math.max(-1, Math.min(0.999969, r[i])) * 32768);
      if (Math.abs(q) > maxLsb) maxLsb = Math.abs(q);
      if (q !== 0) lsbBad++;
    }
  }
  const rms = Math.sqrt(sumD2 / n);
  return {
    lag, comparedSamplesPerChannel: hi - lo, oursLength: ours[0].length, refLength: ref[0].length,
    maxAbs, rms, snrDb: sumD2 === 0 ? Infinity : 10 * Math.log10(sumR2 / sumD2),
    maxLsb16: maxLsb, pctSamplesDifferentAt16bit: 100 * lsbBad / n,
    isoRms: rms < ISO_RMS, isoMax: maxAbs <= ISO_MAX,
  };
}

if (process.argv[1] && process.argv[1].endsWith('compare.mjs')) {
  const rows = [];
  for (const f of files) {
    const bytes = new Uint8Array(readFileSync(f));
    const t0 = performance.now();
    const dec = decodeAll(bytes);
    const ms = performance.now() - t0;
    const ref = refDecode(f, dec.channels.length);
    const cfg = config[basename(f)] || {};
    const m = comparePcm(dec.channels, ref, cfg.skip || []);
    let vec = null;
    if (f.endsWith('.bit') && existsSync(f.replace(/\.bit$/, '.pcm'))) {
      // Second, independent reference: the 16-bit reference PCM shipped with the conformance bitstream.
      const raw = readFileSync(f.replace(/\.bit$/, '.pcm'));
      const i16 = new Int16Array(raw.buffer, raw.byteOffset, Math.floor(raw.length / 2));
      const nc = dec.channels.length, n = Math.floor(i16.length / nc);
      const rp = Array.from({ length: nc }, (_, c) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = i16[i * nc + c] / 32768; return a; });
      if (Math.abs(n - dec.channels[0].length) <= 4 * dec.file.samplesPerFrame) vec = comparePcm(dec.channels, rp, cfg.skip || []); // otherwise the vector PCM has a different length/layout: not comparable
    }
    const file = dec.file;
    const row = {
      file: basename(f), format: `${file.header.version} L3 ${file.sampleRate} Hz ${file.modeName} ${file.vbr ? 'VBR' : 'CBR ' + file.bitrateKbps}`,
      frames: file.frameCount, concealed: dec.concealed, excluded: cfg.why || null, vsVectorPcm: vec, decodeMsPerAudioSec: +(ms / (dec.channels[0].length / file.sampleRate)).toFixed(2), ...m,
    };
    rows.push(row);
    console.log(`${row.file.padEnd(34)} ${row.format.padEnd(40)} lag ${String(m.lag).padStart(5)} n=${m.comparedSamplesPerChannel} len ours/ref ${m.oursLength}/${m.refLength}  max=${m.maxAbs.toExponential(2)} rms=${m.rms.toExponential(2)} snr=${m.snrDb.toFixed(1)}dB lsb16max=${m.maxLsb16} ISO(rms,max)=${m.isoRms ? 'Y' : 'N'},${m.isoMax ? 'Y' : 'N'} concealed=${dec.concealed}` + (vec ? `
   vs vector PCM (16-bit): lag ${vec.lag} max=${vec.maxAbs.toExponential(2)} rms=${vec.rms.toExponential(2)} snr=${vec.snrDb.toFixed(1)}dB` : ''));
  }
  if (jsonOut) writeFileSync(jsonOut, JSON.stringify(rows, null, 1));
}
