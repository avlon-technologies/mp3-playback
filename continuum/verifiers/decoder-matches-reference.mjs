// Claim verifier for the requirement DecoderMatchesReference (continuum/verification/decoder-matches-reference.verification.json).
// The claim quotes the requirement's whole compiled statement.
//
// It records VALUES the checks observed, never verdicts or levels. The Host judges them against the declaration. The result
// document is written by the vendored kit result writer (continuum/verifiers/vendor/result-writer.mjs), with no npm dependency.
//
//   node continuum/verifiers/decoder-matches-reference.mjs --implementation <checkout> [--result <file> --out <dir> --commit <sha> ...]
// Without --result nothing is written and nothing is judged: a local preview is printed.
//
// What is executed, on a checkout of the commit under assessment:
//   - the project's own decoder (src/decoder/mp3file.js, decodeAll), on every committed fixture;
//   - a comparison with the committed reference PCM (test/fixtures/reference/*.f32le, ffmpeg mp3float, test-only), by the
//     method of docs/VERIFICATION.md §1: lag 0, both sides gapless-trimmed, float comparison, max abs error and
//     SNR = 10 log10(sum ref^2 / sum err^2), over every channel.
// Nothing here reads reference-metrics.json: its `measured` values are past measurements, never observations of this commit.
// The scope (which files, and which formats they cover) is read from the fixtures' own frame headers by a parser in this file,
// independent of the decoder under test.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createResultWriter } from './vendor/result-writer.mjs';

const w = createResultWriter({
  declaration: new URL('../verification/decoder-matches-reference.verification.json', import.meta.url),
  sources: [import.meta.url],
  modelSource: 'continuum/model/mp3-plackback.adl',
});
const impl = w.implementation;
const FIX = 'test/fixtures';
const MAX_ABS = 2 ** -14; // docs/VERIFICATION.md §1: max abs error <= 2^-14 ...
const MIN_SNR_DB = 90; // ... and SNR >= 90 dB, on every file
const ISO_RMS = 2 ** -15 / Math.sqrt(12); // ISO/IEC 11172-4 full accuracy: reported, not required
const EDGE = 2 * 1152; // the boundary: the first and last two frames' worth of samples, where decoder delay and padding are trimmed
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const at = (rel) => join(impl, ...rel.split('/'));

// ---- an MPEG audio frame-header reader, independent of src/ ------------------------------------------------------------------------
const BR = { 1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
const VERSION = { 3: 'MPEG-1', 2: 'MPEG-2', 0: 'MPEG-2.5' };
function header(b, o) {
  if (o + 4 > b.length || b[o] !== 0xff || (b[o + 1] & 0xe0) !== 0xe0) return null;
  const v = (b[o + 1] >> 3) & 3, layer = (b[o + 1] >> 1) & 3, bri = b[o + 2] >> 4, sri = (b[o + 2] >> 2) & 3;
  if (v === 1 || layer === 0 || bri === 0 || bri === 15 || sri === 3) return null;
  const lsf = v !== 3;
  const mode = b[o + 3] >> 6;
  const out = { version: VERSION[v], layer: 4 - layer, sampleRate: SR[v][sri], mode, modeExt: (b[o + 3] >> 4) & 3, padding: (b[o + 2] >> 1) & 1 };
  if (out.layer !== 3) return { ...out, size: 0 };
  out.bitrate = BR[lsf ? 2 : 1][bri];
  out.size = Math.floor(((lsf ? 72000 : 144000) * out.bitrate) / out.sampleRate) + out.padding;
  out.sideInfo = lsf ? (mode === 3 ? 9 : 17) : (mode === 3 ? 17 : 32);
  return out;
}
function frames(b) {
  let o = 0;
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) o = 10 + ((b[6] & 0x7f) << 21 | (b[7] & 0x7f) << 14 | (b[8] & 0x7f) << 7 | (b[9] & 0x7f)) + (b[5] & 0x10 ? 10 : 0);
  const list = [];
  while (o < b.length) {
    const h = header(b, o);
    if (!h || h.layer !== 3 || h.size < 4) break;
    list.push({ offset: o, ...h });
    o += h.size;
  }
  return list;
}
/** The format of one fixture, from its frame headers: what the vision's format classes are decided from. */
function formatOf(b) {
  const fs = frames(b);
  if (!fs.length) return null;
  const first = fs[0], tagAt = first.offset + 4 + first.sideInfo;
  const tag = String.fromCharCode(...b.subarray(tagAt, tagAt + 4));
  const audio = tag === 'Xing' || tag === 'Info' ? fs.slice(1) : fs; // a Xing/Info frame carries the tag, not audio
  const rates = new Set(audio.map((f) => f.bitrate));
  const count = (p) => audio.filter(p).length;
  return {
    version: first.version, sampleRate: first.sampleRate, audioFrames: audio.length, tag: tag === 'Xing' || tag === 'Info' ? tag : null,
    vbr: rates.size > 1 || tag === 'Xing', bitrateKbps: rates.size === 1 ? [...rates][0] : null,
    monoFrames: count((f) => f.mode === 3),
    stereoModeFrames: count((f) => f.mode === 0),
    jointLrFrames: count((f) => f.mode === 1 && f.modeExt === 0),
    jointMsFrames: count((f) => f.mode === 1 && (f.modeExt & 2) === 2),
    jointIntensityFrames: count((f) => f.mode === 1 && (f.modeExt & 1) === 1),
    dualChannelFrames: count((f) => f.mode === 2),
    channels: count((f) => f.mode === 3) === audio.length ? 1 : 2,
  };
}

// ---- the fixtures, their references, and the comparison ----------------------------------------------------------------------------
const manifest = (() => { try { return JSON.parse(readFileSync(at(`${FIX}/reference/MANIFEST.json`), 'utf8')); } catch { return null; } })();
const entryOf = (name) => manifest?.files?.find((e) => e.fixture === name) ?? null;
const fixtures = existsSync(at(FIX)) ? readdirSync(at(FIX)).filter((f) => f.toLowerCase().endsWith('.mp3')).sort() : [];
const pathOf = (name) => `${FIX}/${name}`;
const bytesOf = (name) => new Uint8Array(readFileSync(at(pathOf(name))));
function referenceOf(name, channels) {
  const e = entryOf(name);
  const buf = readFileSync(at(`${FIX}/${e.reference}`));
  const inter = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
  const n = inter.length / channels;
  return Array.from({ length: channels }, (_, c) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = inter[i * channels + c]; return a; });
}
/** ours vs ref over sample range [from, to) of every channel, at lag 0. */
function measure(ours, ref, from, to) {
  let maxAbs = 0, se = 0, sr = 0, n = 0;
  for (let c = 0; c < ref.length; c++) {
    for (let i = from; i < to; i++) { const d = ours[c][i] - ref[c][i]; maxAbs = Math.max(maxAbs, Math.abs(d)); se += d * d; sr += ref[c][i] * ref[c][i]; n++; }
  }
  return { maxAbs, rms: Math.sqrt(se / Math.max(1, n)), snrDb: se === 0 ? null : 10 * Math.log10(sr / se), exact: se === 0 };
}

const mod = await import(pathToFileURL(at('src/decoder/mp3file.js')).href);
const decoded = new Map();
const decode = (name) => { if (!decoded.has(name)) decoded.set(name, mod.decodeAll(bytesOf(name))); return decoded.get(name); };

// ---- scope: which files, and which of the vision's format classes they cover ---------------------------------------------------------
const formats = new Map();
{
  const unresolved = [];
  const discovered = [];
  if (!manifest) unresolved.push({ path: `${FIX}/reference/MANIFEST.json`, why: 'the reference manifest is missing or not JSON' });
  for (const name of fixtures) {
    const p = pathOf(name);
    const e = entryOf(name);
    const f = formatOf(bytesOf(name));
    if (!f) { unresolved.push({ path: p, why: 'no MPEG audio Layer III frame could be read from it' }); continue; }
    formats.set(name, f);
    if (!e) { unresolved.push({ path: p, why: 'no reference PCM is listed for it in reference/MANIFEST.json' }); continue; }
    if (sha256(readFileSync(at(p))) !== e.fixtureSha256) { unresolved.push({ path: p, why: 'its bytes differ from the fixture the reference was made from (MANIFEST fixtureSha256)' }); continue; }
    if (!existsSync(at(`${FIX}/${e.reference}`)) || sha256(readFileSync(at(`${FIX}/${e.reference}`))) !== e.referenceSha256) { unresolved.push({ path: p, why: `its reference ${e.reference} is missing or differs from MANIFEST referenceSha256` }); continue; }
    discovered.push(p);
  }
  for (const e of manifest?.files ?? []) if (!fixtures.includes(e.fixture)) unresolved.push({ path: pathOf(e.fixture), why: 'listed in reference/MANIFEST.json but not committed' });
  const inScope = [...formats].filter(([n]) => discovered.includes(pathOf(n)));
  const having = (p) => inScope.filter(([, f]) => p(f)).map(([n]) => pathOf(n));
  const classes = {
    mono: having((f) => f.monoFrames > 0),
    stereo: having((f) => f.stereoModeFrames > 0), // the stereo channel mode only: joint-stereo-mode frames are never stereo evidence
    jointStereo: having((f) => f.jointMsFrames + f.jointIntensityFrames > 0),
    cbr: having((f) => !f.vbr),
    vbr: having((f) => f.vbr),
    sampleRates: [...new Set(inScope.map(([, f]) => f.sampleRate))].sort((a, b) => a - b),
  };
  for (const k of ['mono', 'stereo', 'jointStereo', 'cbr', 'vbr']) if (!classes[k].length) unresolved.push({ path: `format:${k}`, why: `no fixture with a reference covers ${k}, which VISION success criterion 1 requires` });
  if (classes.sampleRates.length < 2) unresolved.push({ path: 'format:sample-rates', why: `the fixtures cover ${classes.sampleRates.length} sample rate(s); VISION success criterion 1 requires at least two` });
  w.completed('reference-scope', { path: `${FIX}/**`, inputs: { manifest: manifest ? sha256(readFileSync(at(`${FIX}/reference/MANIFEST.json`))) : null, fixtures } }, {
    method: 'list test/fixtures/*.mp3; pair each with its reference PCM through reference/MANIFEST.json and check both digests; read every frame header with a parser independent of src/ to classify the formats the set covers',
    discovered, unresolved, classes,
    stereoChannelModeFiles: having((f) => f.stereoModeFrames > 0),
    intensityStereoFiles: having((f) => f.jointIntensityFrames > 0),
    formats: Object.fromEntries(inScope.map(([n, f]) => [pathOf(n), f])),
  });
}

// ---- the cases, on every fixture ---------------------------------------------------------------------------------------------------
for (const name of fixtures) {
  const p = pathOf(name);
  const f = formats.get(name);
  if (!f || !entryOf(name)) continue; // not in scope: the scope check names why
  const inputs = { fixture: entryOf(name).fixtureSha256, reference: entryOf(name).referenceSha256 };

  // allowed: the whole file, against the reference, by the documented method
  try {
    const d = decode(name);
    const ref = referenceOf(name, f.channels);
    const n = ref[0].length;
    const sameChannels = d.channels.length === ref.length;
    const covers = sameChannels && d.channels[0].length >= n;
    const m = covers ? measure(d.channels, ref, 0, n) : null;
    w.completed('decodes-within-threshold', { path: p, inputs }, {
      coversReference: covers,
      maxAbsAtMost2pow14: !!m && m.maxAbs <= MAX_ABS,
      snrAtLeast90dB: !!m && (m.exact || m.snrDb >= MIN_SNR_DB),
      maxAbs: m?.maxAbs ?? null, rmsError: m?.rms ?? null, snrDb: m ? (m.exact ? 'exact' : Number(m.snrDb.toFixed(2))) : null,
      isoFullAccuracy: !!m && m.rms < ISO_RMS && m.maxAbs <= MAX_ABS,
      samplesCompared: covers ? n * ref.length : 0, decodedChannels: d.channels.length, referenceChannels: ref.length,
      format: `${f.version} L3 ${f.sampleRate} Hz ${f.channels === 1 ? 'mono' : f.stereoModeFrames === f.audioFrames ? 'stereo' : f.stereoModeFrames ? 'stereo + joint stereo' : 'joint stereo'} ${f.vbr ? 'VBR' : `CBR ${f.bitrateKbps}`}`,
    });
  } catch (e) { w.error('decodes-within-threshold', { path: p, inputs }, `the decode or the comparison did not complete: ${e?.message ?? e}`); }

  // boundary: the file's edges, where decoder delay and end padding are trimmed and alignment is decided
  try {
    const d = decode(name);
    const ref = referenceOf(name, f.channels);
    const n = ref[0].length;
    const same = d.channels.length === ref.length && d.channels[0].length === n;
    const k = Math.min(EDGE, n);
    const head = same ? measure(d.channels, ref, 0, k) : null;
    const tail = same ? measure(d.channels, ref, n - k, n) : null;
    w.completed('edges-within-threshold', { path: p, inputs }, {
      sameLengthAsReference: same,
      edgesMaxAbsAtMost2pow14: !!head && head.maxAbs <= MAX_ABS && tail.maxAbs <= MAX_ABS,
      decodedSamples: d.channels[0].length, referenceSamples: n,
      firstEdgeMaxAbs: head?.maxAbs ?? null, lastEdgeMaxAbs: tail?.maxAbs ?? null, edgeSamples: k,
    });
  } catch (e) { w.error('edges-within-threshold', { path: p, inputs }, `the decode or the comparison did not complete: ${e?.message ?? e}`); }

  // rejected: the same bitstream marked Layer II, a format outside the supported set, is refused rather than decoded
  try {
    const b = bytesOf(name);
    for (const fr of frames(b)) b[fr.offset + 1] = (b[fr.offset + 1] & 0xf9) | 0x04; // layer bits 01 (III) -> 10 (II)
    let refused = false, code = null, pcm = 0;
    try { const d = mod.decodeAll(b); pcm = d.channels[0].length; } catch (e) { refused = true; code = e?.code ?? null; }
    w.completed('unsupported-layer-refused', { path: p, inputs: { ...inputs, transform: 'layer bits of every frame header set to Layer II' } }, { refused, pcmSamples: pcm, refusalCode: code });
  } catch (e) { w.error('unsupported-layer-refused', { path: p, inputs }, `the case did not complete: ${e?.message ?? e}`); }
}

// ---- the reporting deliverable: the report states the formats supported (a document, so a static check, at L1 only) ---------------
try {
  const doc = readFileSync(at('docs/VERIFICATION.md'), 'utf8');
  const section = /^## \d+\. Formats supported\s*$/m.exec(doc);
  const end = section ? doc.indexOf('\n## ', section.index + 3) : -1;
  const body = section ? doc.slice(section.index, end < 0 ? undefined : end) : '';
  w.completed('report-states-formats', { path: 'docs/VERIFICATION.md' }, {
    formatsSupportedSection: !!section,
    thresholdStated: /max abs error <= 2\^-14 \(6\.1e-5\) \*\*and\*\* SNR >= 90 dB on every file/.test(doc),
    namesFilesTested: /Files tested:/.test(body),
  });
} catch (e) { w.error('report-states-formats', { path: 'docs/VERIFICATION.md' }, `the report could not be read: ${e?.message ?? e}`); }

w.environment({ decoder: 'src/decoder/mp3file.js decodeAll', reference: manifest?.decoder ?? 'unknown' });
if (w.resultFile) w.write();
else {
  const r = w.result();
  for (const x of r.attestation?.results ?? []) process.stderr.write(`  ${x.check} on ${x.path}: ${x.ran} ${JSON.stringify(x.observed ?? x.detail)}\n`);
  process.stderr.write('local run: nothing written, nothing judged. The Host computes every pass, verdict and level.\n');
}
