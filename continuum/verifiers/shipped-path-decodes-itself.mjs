// Claim verifier for the requirement ShippedPathDecodesItself (continuum/verification/shipped-path-decodes-itself.verification.json).
// The claim quotes the requirement's whole compiled statement.
//
// It EXECUTES the shipped playback path. web/player.js, web/decoder-worker.js, web/overview-worker.js and web/pcm-worklet.js are
// loaded unmodified from the checkout under assessment and driven as the page drives them, with a local MP3 opened, played to its
// end and decoded for the overview. The browser is replaced by stand-ins:
//   - a Worker that runs the worker script in this process, with its own `self`;
//   - an AudioContext, AudioWorkletNode and worklet scope that run the real processor;
//   - TRAPS on every platform decoding entry point and media element: decodeAudioData (any context), AudioDecoder (WebCodecs),
//     Audio / HTMLMediaElement / document.createElement('audio'|'video'), MediaSource, createMediaElementSource,
//     createMediaStreamSource and WebAssembly compilation. A trap records the call, attributes it to the shipped file that made
//     it, and answers with an inert stand-in, so a path that delegates decoding still runs and is observed doing so.
// Every module the shipped code imports is recorded by a resolve hook, so a third-party decoder (a package, a builtin, anything
// outside web/ and src/) on the path is observed. A static scan is not used as evidence here: it counts at L1 only for a
// behavioural claim. test/from-scratch.test.mjs remains the repository's static guard.
//
// It records VALUES, never verdicts or levels. The result is written by the vendored kit writer (continuum/verifiers/vendor/).
//   node continuum/verifiers/shipped-path-decodes-itself.mjs --implementation <checkout> [--result <file> --out <dir> --commit <sha> ...]
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createResultWriter } from './vendor/result-writer.mjs';

const w = createResultWriter({
  declaration: new URL('../verification/shipped-path-decodes-itself.verification.json', import.meta.url),
  sources: [import.meta.url],
  modelSource: 'continuum/model/mp3-plackback.adl',
});
const impl = w.implementation;
const FIX = 'test/fixtures';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const fold = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
const implUrl = pathToFileURL(impl).href.replace(/\/?$/, '/');
const WEB = `${implUrl}web/`, SRC = `${implUrl}src/`;
/** repository-relative path of a file: URL under the checkout, without query or position; null outside it */
const relOf = (url) => {
  const u = String(url).replace(/[?#].*$/, '');
  return fold(u).startsWith(fold(implUrl)) ? decodeURIComponent(u.slice(implUrl.length)) : null;
};
const shipped = (rel) => !!rel && (rel.startsWith('web/') || rel.startsWith('src/') || rel === 'server.mjs');
/** The page's URL space, exactly as server.mjs serves it: /src/... from src/, everything else from web/. */
const pageUrl = (path) => (path.startsWith('/src/') ? `${SRC}${path.slice(5)}` : `${WEB}${path.replace(/^\//, '')}`);

// ---- module resolution and per-worker scopes --------------------------------------------------------------------------------------------
const imports = []; // { from, specifier, to }: every import a shipped module made
const scopes = new Map(); // worker instance id -> its `self`
globalThis.__shippedWorkerScope = (id) => scopes.get(id);
registerHooks({
  resolve(specifier, context, next) {
    const from = relOf(context.parentURL ?? '');
    if (shipped(from) && specifier.startsWith('/')) {
      const r = next(pageUrl(specifier), context);
      imports.push({ from, specifier, to: relOf(r.url) ?? r.url });
      return r;
    }
    const r = next(specifier, context);
    if (shipped(from)) imports.push({ from, specifier, to: relOf(r.url) ?? r.url });
    return r;
  },
  load(url, context, next) {
    const r = next(url, context);
    const m = /[?&]worker=(\d+)/.exec(url);
    // a worker script gets its own global `self`, as a browser's worker global scope does; its bytes are otherwise unchanged
    if (m && relOf(url)?.startsWith('web/')) return { ...r, source: `const self = globalThis.__shippedWorkerScope(${m[1]});${String(r.source)}` };
    return r;
  },
});
/** the shipped modules a decode path loads, as observed by the resolve hook */
const modulesLoaded = (rel) => {
  const seen = new Set([rel]); const queue = [rel];
  while (queue.length) { const f = queue.shift(); for (const x of imports.filter((i) => i.from === f && shipped(i.to))) if (!seen.has(x.to)) { seen.add(x.to); queue.push(x.to); } }
  return [...seen].sort();
};
const reachableImports = (rel) => {
  const seen = new Set([rel]); const out = []; const queue = [rel];
  while (queue.length) {
    const f = queue.shift();
    for (const x of imports.filter((i) => i.from === f)) {
      if (!shipped(x.to)) out.push(`${x.from} -> ${x.to}`);
      else if (!seen.has(x.to)) { seen.add(x.to); queue.push(x.to); }
    }
  }
  return [...new Set(out)].sort();
};

// ---- the stand-in platform, with its traps -------------------------------------------------------------------------------------------
let ctxPath = null; // the worker or worklet whose code is running synchronously now; null = the page's main thread
let fileDigest = null; // sha256 of the opened file's bytes
const trace = { calls: [], reads: [], handoffs: [], workerChunks: [], outputChunks: [], workers: [], worklets: [] };
const bytesOf = (v) => (v instanceof ArrayBuffer ? new Uint8Array(v) : ArrayBuffer.isView(v) ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : null);
const isFileBytes = (v) => { const b = bytesOf(v); return !!b && !!fileDigest && b.byteLength > 0 && sha(b) === fileDigest; };
const buffersIn = (m, depth = 0) => (depth > 3 || m === null || typeof m !== 'object' ? [] : bytesOf(m) ? [m] : Object.values(m).flatMap((v) => buffersIn(v, depth + 1)));
function callerPath() {
  const lines = String(new Error().stack).split('\n').slice(2);
  for (const l of lines) { const m = /(file:\/\/\/[^\s)]+?):\d+:\d+/.exec(l); const rel = m && relOf(m[1]); if (shipped(rel)) return rel; }
  return null;
}
const where = () => ctxPath ?? callerPath() ?? 'unattributed';
function trap(api, args = []) {
  const at = where();
  trace.calls.push({ api, path: at });
  for (const a of args) if (isFileBytes(a)) trace.handoffs.push({ to: `platform:${api}`, from: at });
}
const later = (fn) => setImmediate(fn);
const clone = (m, transfer) => structuredClone(m, { transfer: (transfer ?? []).filter((t) => t instanceof ArrayBuffer) });
const audioBufferStandIn = (rate) => ({ sampleRate: rate || 44100, length: 0, duration: 0, numberOfChannels: 0, getChannelData: () => new Float32Array(0), copyFromChannel() {} });
const inert = (api) => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => `[${api} stand-in]` : k === 'then' ? undefined : inert(api)), apply: () => inert(api), construct: () => inert(api) });

let workerSeq = 0;
class ShippedWorker {
  constructor(url, opts) {
    this.id = ++workerSeq; this.url = String(url); this.path = relOf(pageUrl(this.url)); this.onmessage = null; this.onerror = null; this.terminated = false;
    trace.workers.push({ id: this.id, path: this.path, by: callerPath() });
    const scope = {
      onmessage: null,
      postMessage: (m, t) => {
        if (m && m.type === 'chunk') trace.workerChunks.push({ worker: this.path, start: m.start, l: Float32Array.from(m.l), r: m.r ? Float32Array.from(m.r) : null, error: null });
        if (m && m.type === 'error') trace.workerChunks.push({ worker: this.path, error: m.code ?? 'error' });
        for (const b of buffersIn(m)) if (isFileBytes(b)) trace.handoffs.push({ to: 'main', from: this.path });
        const data = clone(m, t);
        later(() => { if (!this.terminated && this.onmessage) this.onmessage({ data }); });
      },
      importScripts: (...u) => trap('importScripts', u),
      close: () => { this.terminated = true; },
    };
    scopes.set(this.id, scope);
    this.ready = import(`${pageUrl(this.url)}?worker=${this.id}`).then(() => scope, (e) => { later(() => this.onerror?.({ message: e.message })); throw e; });
    this.ready.catch(() => {});
    void opts;
  }
  postMessage(m, transfer) {
    for (const b of buffersIn(m)) if (isFileBytes(b)) trace.handoffs.push({ to: this.path, from: where() });
    const data = clone(m, transfer);
    this.ready.then((scope) => later(() => {
      if (this.terminated || !scope.onmessage) return;
      const before = ctxPath; ctxPath = this.path;
      try { scope.onmessage({ data }); } finally { ctxPath = before; }
    }), () => {});
  }
  terminate() { this.terminated = true; }
}

function makePort() { return { onmessage: null, peer: null, postMessage(m, t) { const p = this.peer; const data = clone(m, t); later(() => { if (p?.onmessage) p.onmessage({ data }); }); } }; }
let workletSeq = 0;
function contexts(record) {
  class StandInContext {
    constructor(opts = {}) {
      this.sampleRate = opts.sampleRate ?? 44100; this.state = 'suspended'; this.destination = { kind: 'destination' }; this.processors = {}; this.currentTime = 0;
      this.audioWorklet = {
        addModule: async (url) => {
          const id = ++workletSeq; const path = relOf(pageUrl(String(url)));
          trace.worklets.push({ path, by: callerPath() });
          globalThis.registerProcessor = (name, cls) => { this.processors[name] = { cls, path }; };
          globalThis.sampleRate = this.sampleRate; globalThis.currentFrame = 0;
          await import(`${pageUrl(String(url))}?worklet=${id}`);
        },
      };
      record?.(this);
    }
    createAnalyser() { return { fftSize: 2048, smoothingTimeConstant: 0.8, frequencyBinCount: 1024, connect() {}, disconnect() {}, getByteFrequencyData() {}, getFloatTimeDomainData() {} }; }
    createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; }
    async resume() { this.state = 'running'; }
    async suspend() { this.state = 'suspended'; }
    async close() { this.state = 'closed'; }
    decodeAudioData(buf, ok) { trap('decodeAudioData', [buf]); const b = audioBufferStandIn(this.sampleRate); ok?.(b); return Promise.resolve(b); }
    createMediaElementSource(el) { trap('createMediaElementSource', [el]); return inert('MediaElementAudioSourceNode'); }
    createMediaStreamSource(s) { trap('createMediaStreamSource', [s]); return inert('MediaStreamAudioSourceNode'); }
  }
  return StandInContext;
}
class StandInNode {
  constructor(ctx, name, opts) {
    const reg = ctx.processors[name];
    if (!reg) throw new Error(`AudioWorkletNode: no processor ${name} is registered`);
    this.name = name; this.port = makePort(); this.ctx = ctx; this.opts = opts;
    this.proc = new reg.cls(); this.proc.__path = reg.path;
    this.proc.port.peer = this.port; this.port.peer = this.proc.port;
    if (name === 'pcm-player') {
      const send = this.port.postMessage.bind(this.port);
      this.port.postMessage = (m, t) => { if (m?.type === 'chunk') trace.outputChunks.push({ epoch: m.epoch, start: m.start, l: Float32Array.from(m.l), r: m.r ? Float32Array.from(m.r) : null }); else if (m?.type === 'flush') trace.outputChunks.push({ flush: m.epoch }); send(m, t); };
    }
    ctx.nodes = [...(ctx.nodes ?? []), this];
  }
  connect() {} disconnect() {}
}

const SAVED = ['Worker', 'AudioContext', 'webkitAudioContext', 'OfflineAudioContext', 'AudioWorkletNode', 'AudioWorkletProcessor', 'registerProcessor', 'sampleRate', 'currentFrame', 'AudioDecoder', 'Audio', 'HTMLMediaElement', 'HTMLAudioElement', 'HTMLVideoElement', 'MediaSource', 'ManagedMediaSource', 'document'];
function install(record) {
  const saved = Object.fromEntries(SAVED.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const Ctx = contexts(record);
  const trapClass = (api) => class { constructor(...a) { trap(api, a); return inert(api); } };
  const wasm = {};
  for (const k of ['compile', 'instantiate', 'compileStreaming', 'instantiateStreaming']) {
    wasm[k] = WebAssembly[k];
    if (typeof wasm[k] === 'function') WebAssembly[k] = function (...a) { if (callerPath()) trap(`WebAssembly.${k}`, a); return wasm[k].apply(this, a); };
  }
  const defs = {
    Worker: ShippedWorker, AudioContext: Ctx, webkitAudioContext: Ctx, OfflineAudioContext: class extends Ctx { constructor(a, b, c) { super(typeof a === 'object' ? a : { sampleRate: c }); } async startRendering() { return audioBufferStandIn(this.sampleRate); } },
    AudioWorkletNode: StandInNode, AudioWorkletProcessor: class { constructor() { this.port = makePort(); } }, AudioDecoder: trapClass('AudioDecoder'), Audio: trapClass('Audio'), HTMLMediaElement: trapClass('HTMLMediaElement'),
    HTMLAudioElement: trapClass('HTMLAudioElement'), HTMLVideoElement: trapClass('HTMLVideoElement'), MediaSource: trapClass('MediaSource'), ManagedMediaSource: trapClass('ManagedMediaSource'),
    document: { createElement: (tag) => { if (/^(audio|video)$/i.test(String(tag))) { trap(`createElement(${String(tag).toLowerCase()})`); return inert('HTMLMediaElement'); } return inert('Element'); } },
  };
  for (const [k, v] of Object.entries(defs)) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  return () => {
    for (const [k, d] of Object.entries(saved)) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
    for (const [k, f] of Object.entries(wasm)) if (f) WebAssembly[k] = f;
  };
}

// ---- one file through the shipped path ---------------------------------------------------------------------------------------------
const mod = await import(pathToFileURL(join(impl, 'src', 'decoder', 'mp3file.js')).href); // the project's decoder: the oracle for "its own"
let runSeq = 0;
const tick = () => new Promise((r) => setImmediate(r));
async function playThroughShippedPath(name, bytes) {
  for (const k of Object.keys(trace)) trace[k] = [];
  fileDigest = sha(bytes);
  const ctxs = [];
  const restore = install((c) => ctxs.push(c));
  const run = ++runSeq;
  try {
    const { Player } = await import(`${pageUrl('/player.js')}?run=${run}`);
    const player = new Player();
    const file = { name, size: bytes.byteLength, type: 'audio/mpeg', lastModified: 0, arrayBuffer: async () => { trace.reads.push({ path: where(), api: 'File.arrayBuffer' }); return bytes.slice().buffer; } };
    await player.open(file);
    let quanta = 0;
    const limit = Math.ceil(((player.total || 0) + 48000 * 4) / 128) * 3 + 2000;
    const out = [[new Float32Array(128), new Float32Array(128)]];
    while (quanta < limit) {
      const node = ctxs.at(-1)?.nodes?.find((n) => n.name === 'pcm-player');
      const doneOverview = !player.overviewWorker || (player.overview && player.overview.fraction >= 1);
      if ((player.state === 'ended' || player.error || player.state === 'idle') && doneOverview) break;
      if (node && ctxs.at(-1).state === 'running') {
        const before = ctxPath; ctxPath = node.proc.__path;
        try { node.proc.process([[]], out); } finally { ctxPath = before; }
        globalThis.currentFrame += 128; quanta++;
      }
      if (quanta % 4 === 0 || !node) { await tick(); await tick(); }
      if (!node) quanta++;
    }
    for (let i = 0; i < 20; i++) await tick();
    return { player, quanta };
  } finally { restore(); }
}

/** Compare what the shipped path produced with the project's decoder run directly on the same bytes. */
function judgeRun(name, bytes, { player }) {
  let ref = null, refusal = null;
  try { ref = mod.decodeAll(bytes); } catch (e) { refusal = e?.code ?? 'error'; }
  const total = ref ? ref.channels[0].length : 0;
  const nch = ref ? ref.channels.length : 0;
  // PCM the page handed to the audio output, in the last epoch: every sample once, equal to the project's decode
  const lastFlush = trace.outputChunks.filter((c) => c.flush !== undefined).at(-1)?.flush;
  const chunks = trace.outputChunks.filter((c) => c.flush === undefined && c.epoch === lastFlush);
  let delivered = 0, outputEqual = !!ref && chunks.length > 0;
  const seen = ref ? new Uint8Array(total) : null;
  for (const c of chunks) {
    for (let i = 0; i < c.l.length; i++) {
      const k = c.start + i; delivered++;
      if (!ref || k < 0 || k >= total || seen[k]) { outputEqual = false; continue; }
      seen[k] = 1;
      if (c.l[i] !== ref.channels[0][k] || (nch > 1 && (!c.r || c.r[i] !== ref.channels[1][k]))) outputEqual = false;
    }
  }
  if (ref && seen.some((x) => !x)) outputEqual = false;
  // what the decoder worker returned
  const dec = trace.workerChunks.filter((c) => c.worker === 'web/decoder-worker.js');
  const workerEqual = !!ref && dec.length > 0 && dec.every((c) => !c.error && c.l.every((v, i) => v === ref.channels[0][c.start + i]) && (nch < 2 || (c.r && c.r.every((v, i) => v === ref.channels[1][c.start + i]))));
  // the overview, recomputed from the project's decode: 480 buckets of the RMS of the channel mean
  let overviewEqual = false;
  if (ref && player.overview && player.overview.fraction >= 1) {
    const B = 480, tot = Math.max(1, total), s = new Float64Array(B), n = new Float64Array(B);
    const L = ref.channels[0], R = ref.channels[1] ?? L;
    for (let i = 0; i < total; i++) { const b = Math.min(B - 1, Math.floor((i / tot) * B)); const v = 0.5 * (L[i] + R[i]); s[b] += v * v; n[b]++; }
    overviewEqual = player.overview.rms.length === B && [...player.overview.rms].every((v, b) => Math.abs(v - (n[b] ? Math.sqrt(s[b] / n[b]) : 0)) <= 1e-6);
  }
  const callsAt = (p) => [...new Set(trace.calls.filter((c) => c.path === p || (p === 'web/player.js' && c.path === 'unattributed')).map((c) => c.api))].sort();
  return {
    ref, refusal, total, delivered, outputEqual, workerEqual, overviewEqual,
    concealed: ref ? ref.concealed : 0,
    workerError: dec.find((c) => c.error)?.error ?? null,
    playerError: player.error?.code ?? null, playerMessage: player.error?.message ?? null, state: player.state,
    callsAt,
  };
}

// ---- inputs -----------------------------------------------------------------------------------------------------------------------
const fixtures = readdirSync(join(impl, ...FIX.split('/'))).filter((f) => f.toLowerCase().endsWith('.mp3')).sort();
const fixtureBytes = (f) => new Uint8Array(readFileSync(join(impl, ...FIX.split('/'), f)));
const BR = { 1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
/** frame offsets, read independently of src/ */
function frameOffsets(b) {
  let o = 0; const out = [];
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) o = 10 + ((b[6] & 0x7f) << 21 | (b[7] & 0x7f) << 14 | (b[8] & 0x7f) << 7 | (b[9] & 0x7f)) + (b[5] & 0x10 ? 10 : 0);
  while (o + 4 <= b.length && b[o] === 0xff && (b[o + 1] & 0xe0) === 0xe0) {
    const v = (b[o + 1] >> 3) & 3, layer = (b[o + 1] >> 1) & 3, bri = b[o + 2] >> 4, sri = (b[o + 2] >> 2) & 3;
    if (v === 1 || layer !== 1 || bri === 0 || bri === 15 || sri === 3) break;
    const sr = SR[v][sri], br = BR[v === 3 ? 1 : 2][bri];
    out.push(o); o += Math.floor(((v === 3 ? 144000 : 72000) * br) / sr) + ((b[o + 2] >> 1) & 1);
  }
  return out;
}
const asLayer2 = (b) => { const c = b.slice(); for (const o of frameOffsets(c)) c[o + 1] = (c[o + 1] & 0xf9) | 0x04; return c; };
/** noise over three stretches inside the audio, as tools/make-badfiles.mjs damages its corrupt-frames file */
const damaged = (b) => { const c = b.slice(); let x = 4242; for (const f of [0.3, 0.55, 0.8]) { const s = Math.floor(c.length * f); for (let i = s; i < s + 900 && i < c.length; i++) { x = (x * 1103515245 + 12345) >>> 0; c[i] = x >>> 24; } } return c; };

// ---- the static half of the scope rule: the page's module graph and every place it reads a file's bytes ------------------------------
function pageGraph() {
  const html = readFileSync(join(impl, 'web', 'index.html'), 'utf8');
  const start = [...html.matchAll(/<script[^>]*\bsrc=["']([^"']+)["']/g)].map((m) => m[1]);
  const files = new Set(); const queue = start.map((u) => relOf(pageUrl(u)));
  const edges = [];
  while (queue.length) {
    const f = queue.shift(); if (!f || files.has(f)) continue; files.add(f);
    let text = ''; try { text = readFileSync(join(impl, ...f.split('/')), 'utf8'); } catch { continue; }
    const dir = f.slice(0, f.lastIndexOf('/') + 1);
    const refs = [
      ...[...text.matchAll(/\bimport\s+(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/g)].map((m) => ['import', m[1]]),
      ...[...text.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => ['import()', m[1]]),
      ...[...text.matchAll(/new\s+(?:Shared)?Worker\(\s*['"]([^'"]+)['"]/g)].map((m) => ['Worker', m[1]]),
      ...[...text.matchAll(/addModule\(\s*['"]([^'"]+)['"]/g)].map((m) => ['addModule', m[1]]),
    ];
    for (const [how, u] of refs) {
      const to = u.startsWith('/') ? relOf(pageUrl(u)) : u.startsWith('.') ? relOf(new URL(u, `${implUrl}${dir}`).href) : u;
      edges.push({ from: f, how, to }); if (shipped(to)) queue.push(to);
    }
  }
  const readSites = [];
  for (const f of files) {
    const text = readFileSync(join(impl, ...f.split('/')), 'utf8');
    if (/\.arrayBuffer\s*\(|\bFileReader\b|\.stream\s*\(\s*\)|\.bytes\s*\(\s*\)/.test(text)) readSites.push(f);
  }
  return { modules: [...files].sort(), edges, readSites: readSites.sort() };
}

// ---- run ----------------------------------------------------------------------------------------------------------------------------
const PATHS = { player: null, decoder: 'web/decoder-worker.js', overview: 'web/overview-worker.js' };
const runs = [];
let scopeTrace = null;
for (const f of fixtures) {
  const bytes = fixtureBytes(f);
  const r = await playThroughShippedPath(f, bytes);
  const j = judgeRun(f, bytes, r);
  if (!scopeTrace) scopeTrace = { reads: [...trace.reads], handoffs: [...trace.handoffs], workers: [...trace.workers], worklets: [...trace.worklets] };
  runs.push({ f, j, reads: [...trace.reads], handoffs: [...trace.handoffs] });
}

// scope: where the opened file's bytes go, observed, and checked against every place the page's code could read them
{
  const graph = pageGraph();
  const discovered = new Set(); const unresolved = [];
  for (const r of runs) {
    for (const x of r.reads) { if (shipped(x.path)) discovered.add(x.path); else unresolved.push({ path: x.path, why: 'the file is read by code that is not a shipped file' }); }
    for (const h of r.handoffs) {
      if (h.to === 'main') continue;
      if (shipped(h.to)) discovered.add(h.to);
      else unresolved.push({ path: h.to, why: `the opened file's bytes are handed to ${h.to.replace(/^platform:/, '')} from ${h.from}, which is not a shipped file of this project` });
    }
  }
  PATHS.player = [...discovered].find((p) => runs.some((r) => r.reads.some((x) => x.path === p))) ?? 'web/player.js';
  for (const s of graph.readSites) if (!discovered.has(s)) unresolved.push({ path: s, why: 'it can read a file\'s bytes (static site), and the run did not observe where those bytes go' });
  const uniq = [...new Map(unresolved.map((u) => [`${u.path}|${u.why}`, u])).values()];
  w.completed('shipped-decode-paths', { path: 'web/**', inputs: { fixtures } }, {
    method: 'open and play every committed fixture through the shipped page code with the stand-in platform; every shipped file that reads the opened file or is handed its bytes is a decode path; every static byte-read site in the page\'s module graph (web/index.html, its imports, Workers and worklet modules) must be among them',
    discovered: [...discovered].sort(), unresolved: uniq,
    pageModules: graph.modules, byteReadSites: graph.readSites,
    workersStarted: [...new Set(runs.length ? scopeTrace.workers.map((x) => `${x.path} (by ${x.by})`) : [])].sort(),
    workletModules: [...new Set(scopeTrace?.worklets.map((x) => x.path) ?? [])].sort(),
  });
}

const all = (k) => runs.every((r) => r.j[k]);
const callsOn = (p, rs = runs) => [...new Set(rs.flatMap((r) => r.j.callsAt(p)))].sort();
const okRuns = runs.filter((r) => r.j.ref);
const inputs = { fixtures: Object.fromEntries(fixtures.map((f) => [f, sha(fixtureBytes(f))])) };

// allowed: every fixture plays to its end through the shipped path, decoded by the project's decoder, with no platform decoder
w.completed('own-decoder-on-shipped-path', { path: PATHS.player, inputs }, {
  platformDecoderCalls: callsOn(PATHS.player, okRuns), foreignImports: reachableImports(PATHS.player),
  modulesLoaded: modulesLoaded(PATHS.player),
  outputEqualsProjectDecoder: okRuns.length === fixtures.length && all('outputEqual'), everyFilePlayedToEnd: runs.every((r) => r.j.state === 'ended'),
  samplesDelivered: runs.reduce((a, r) => a + r.j.delivered, 0), files: fixtures.length,
});
w.completed('own-decoder-on-shipped-path', { path: PATHS.decoder, inputs }, {
  platformDecoderCalls: callsOn(PATHS.decoder, okRuns), foreignImports: reachableImports(PATHS.decoder),
  modulesLoaded: modulesLoaded(PATHS.decoder),
  outputEqualsProjectDecoder: okRuns.length === fixtures.length && all('workerEqual'), everyFilePlayedToEnd: runs.every((r) => r.j.state === 'ended'),
});
w.completed('own-decoder-on-shipped-path', { path: PATHS.overview, inputs }, {
  platformDecoderCalls: callsOn(PATHS.overview, okRuns), foreignImports: reachableImports(PATHS.overview),
  modulesLoaded: modulesLoaded(PATHS.overview),
  outputEqualsProjectDecoder: okRuns.length === fixtures.length && all('overviewEqual'), everyFilePlayedToEnd: runs.every((r) => r.j.state === 'ended'),
});

// rejected: a file the project's decoder does not support is refused; the path never falls back to a platform decoder
{
  const name = 'fx_stereo_44k_vbr_v2.mp3';
  const bytes = asLayer2(fixtureBytes(name));
  const r = await playThroughShippedPath('layer2-' + name, bytes);
  const j = judgeRun(name, bytes, r);
  const rin = { fixture: sha(fixtureBytes(name)), transform: 'every frame header marked Layer II' };
  w.completed('unsupported-file-no-fallback', { path: PATHS.player, inputs: rin }, { refused: j.playerError === 'unsupported', platformDecoderCalls: callsOn(PATHS.player, [{ j }]), samplesDelivered: j.delivered, message: j.playerMessage });
  w.completed('unsupported-file-no-fallback', { path: PATHS.decoder, inputs: rin }, { refused: j.workerError === 'unsupported', platformDecoderCalls: callsOn(PATHS.decoder, [{ j }]), samplesDelivered: j.delivered });
}

// boundary: a damaged file, at the edge of what the decoder can decode, still plays to its end through the project's decoder
{
  const name = 'fx_stereo_44k_cbr128_joint.mp3';
  const bytes = damaged(fixtureBytes(name));
  const r = await playThroughShippedPath('damaged-' + name, bytes);
  const j = judgeRun(name, bytes, r);
  const bin = { fixture: sha(fixtureBytes(name)), transform: 'noise over 900 bytes at 30%, 55% and 80% of the file' };
  const common = { concealedFrames: j.concealed, concealed: j.concealed > 0, playedToEnd: j.state === 'ended' };
  w.completed('damaged-file-still-own-decoder', { path: PATHS.player, inputs: bin }, { platformDecoderCalls: callsOn(PATHS.player, [{ j }]), outputEqualsProjectDecoder: j.outputEqual, ...common });
  w.completed('damaged-file-still-own-decoder', { path: PATHS.decoder, inputs: bin }, { platformDecoderCalls: callsOn(PATHS.decoder, [{ j }]), outputEqualsProjectDecoder: j.workerEqual, ...common });
  w.completed('damaged-file-still-own-decoder', { path: PATHS.overview, inputs: bin }, { platformDecoderCalls: callsOn(PATHS.overview, [{ j }]), outputEqualsProjectDecoder: j.overviewEqual, ...common });
}

w.environment({ platform: 'stand-in browser (Worker, AudioContext, AudioWorklet) with trapped platform decoders, in Node' });
if (w.resultFile) w.write();
else {
  const res = w.result();
  for (const x of res.attestation?.results ?? []) process.stderr.write(`  ${x.check} on ${x.path}: ${x.ran} ${JSON.stringify(x.observed ?? x.detail)}\n`);
  process.stderr.write('local run: nothing written, nothing judged. The Host computes every pass, verdict and level.\n');
}
process.exit(0); // the stand-in ports leave nothing that must finish; exit once the result is written
void sep; void fileURLToPath;
