// Test doubles for the browser APIs used by web/player.js and web/pcm-worklet.js (Worker, AudioContext, AudioWorkletNode,
// AudioWorkletProcessor, registerProcessor, currentFrame, sampleRate). No product code is changed to make this possible: the
// modules only read these as globals, so the tests install stubs and import the real files.

export class FakePort {
  constructor() { this.posted = []; this.onmessage = null; this.peer = null; }
  postMessage(m) { this.posted.push(m); if (this.peer) this.peer(m); }
}

export class FakeWorker {
  static all = [];
  constructor(url, opts) { this.url = url; this.opts = opts; this.sent = []; this.terminated = false; this.onmessage = null; this.onerror = null; this.onSend = null; FakeWorker.all.push(this); }
  postMessage(m, transfer) { this.sent.push(m); if (this.onSend) this.onSend(m); }
  terminate() { this.terminated = true; }
  emit(data) { if (!this.terminated && this.onmessage) this.onmessage({ data }); }
  of(type) { return this.sent.filter((m) => m.type === type); }
}

let registry = null;

export class FakeNode {
  constructor(ctx, name, opts) {
    this.ctx = ctx; this.name = name; this.opts = opts; this.port = new FakePort(); this.connections = [];
    if (name === 'pcm-player' && registry && ctx.bridge) {
      // bridge the port to the REAL processor class from web/pcm-worklet.js
      this.proc = new registry['pcm-player']();
      this.port.peer = (m) => { if (this.proc.port.onmessage) this.proc.port.onmessage({ data: m }); };
      this.proc.port.postMessage = (m) => { this.proc.port.posted.push(m); if (this.port.onmessage) this.port.onmessage({ data: m }); };
    }
    ctx.nodes.push(this);
  }
  connect(n) { this.connections.push(n); }
  disconnect() { this.connections = []; }
}

export class FakeContext {
  constructor(opts) {
    this.sampleRate = opts.sampleRate; this.state = 'suspended'; this.nodes = []; this.closed = false; this.resumeCalls = 0;
    this.destination = { kind: 'destination' }; this.bridge = FakeContext.bridge;
    this.audioWorklet = { addModule: async (url) => { this.module = url; } };
  }
  createAnalyser() { return { connect() {}, frequencyBinCount: 512, getByteFrequencyData() {} }; }
  async resume() { this.state = 'running'; this.resumeCalls++; }
  async close() { this.closed = true; this.state = 'closed'; }
  get currentTime() { return 0; }
}
FakeContext.bridge = false;

/** Install Worker/AudioContext/AudioWorkletNode stubs. With {bridge:true} the pcm-player node talks to the real processor. */
export async function installPlayerEnv({ bridge = false } = {}) {
  FakeWorker.all = [];
  const contexts = [];
  FakeContext.bridge = bridge;
  globalThis.Worker = FakeWorker;
  globalThis.AudioContext = class extends FakeContext { constructor(o) { super(o); contexts.push(this); } };
  globalThis.AudioWorkletNode = FakeNode;
  if (bridge) await installWorkletEnv();
  return { workers: FakeWorker.all, contexts };
}

/** Install AudioWorkletProcessor/registerProcessor/currentFrame/sampleRate and import web/pcm-worklet.js once. */
export async function installWorkletEnv(rate = 44100) {
  globalThis.AudioWorkletProcessor = class { constructor() { this.port = new FakePort(); } };
  globalThis.currentFrame = 0;
  globalThis.sampleRate = rate;
  if (!registry) {
    registry = {};
    globalThis.registerProcessor = (name, cls) => { registry[name] = cls; };
    await import('../../web/pcm-worklet.js');
  }
  return registry;
}

export function newProcessor(name = 'pcm-player') { return new registry[name](); }

/** Run `quanta` render quanta of 128 frames; returns {l, r} concatenated output. */
export function render(proc, quanta, { yieldEach = null } = {}) {
  const l = new Float32Array(quanta * 128), r = new Float32Array(quanta * 128);
  for (let q = 0; q < quanta; q++) {
    const out = [[new Float32Array(128), new Float32Array(128)]];
    proc.process([[]], out);
    globalThis.currentFrame += 128;
    l.set(out[0][0], q * 128); r.set(out[0][1], q * 128);
  }
  void yieldEach;
  return { l, r };
}
export async function renderAsync(proc, quanta) {
  const l = new Float32Array(quanta * 128), r = new Float32Array(quanta * 128);
  for (let q = 0; q < quanta; q++) {
    await Promise.resolve(); await Promise.resolve();
    const out = [[new Float32Array(128), new Float32Array(128)]];
    proc.process([[]], out);
    globalThis.currentFrame += 128;
    l.set(out[0][0], q * 128); r.set(out[0][1], q * 128);
  }
  return { l, r };
}

// ---- synthetic PCM that encodes its own position ---------------------------------------------------------------
// Track A: sample n has value +n/2^20; track B: -(n+1)/2^20 (exactly representable in float32 for n < 2^24).
export const SCALE = 1 << 20;
export function ramp(track, start, n) {
  const l = new Float32Array(n), r = new Float32Array(n);
  for (let i = 0; i < n; i++) { const v = track === 'A' ? (start + i) / SCALE : -(start + i + 1) / SCALE; l[i] = v; r[i] = v; }
  return { l, r };
}
export function decodeSample(v) { return v < 0 ? { track: 'B', n: Math.round(-v * SCALE) - 1 } : { track: 'A', n: Math.round(v * SCALE) }; }

export const INFO = (over = {}) => ({
  version: 'MPEG-1', layer: 3, sampleRate: 44100, channels: 2, modeName: 'stereo', vbr: false, bitrateKbps: 128, minBitrate: 128, maxBitrate: 128,
  frameCount: 383, totalSamples: 441000, duration: 10, id3: {}, samplesPerFrame: 1152, skipStart: 0, gapless: false, skippedBytes: 0, truncated: false, ...over,
});

export const fakeFile = (name = 'a.mp3') => ({ name, arrayBuffer: async () => new ArrayBuffer(16) });

export const ticks = async (n = 12) => { for (let i = 0; i < n; i++) await Promise.resolve(); await new Promise((r) => setImmediate(r)); };
export async function until(pred, what = 'condition', tries = 200) {
  for (let i = 0; i < tries; i++) { if (pred()) return; await ticks(2); }
  throw new Error('timed out waiting for ' + what);
}

export const CHUNK = 12 * 1152; // samples per decode request (READ_FRAMES in web/player.js)

/** Open a file on `player` and answer the decoder worker with `info`. Returns the decoder FakeWorker. */
export async function openOk(env, player, { name = 'a.mp3', info = INFO(), serve = null } = {}) {
  const before = env.workers.length;
  const p = player.open(fakeFile(name));
  await until(() => env.workers.length > before && env.workers.at(-1).sent.some((m) => m.type === 'open'), 'open request');
  const w = env.workers.at(-1);
  if (serve) w.serve = autoServe(w, serve);
  w.emit({ type: 'opened', id: w.of('open')[0].id, info });
  await p;
  return w;
}

/** Make a decoder FakeWorker answer 'read'/'seek' like the real worker, serving `track` samples (asynchronously). */
export function autoServe(w, { track = 'A', total = 441000 } = {}) {
  let cursor = 0;
  const state = { get cursor() { return cursor; }, served: [] };
  w.onSend = (m) => {
    if (m.type === 'seek') cursor = m.sample;
    if (m.type === 'read') {
      queueMicrotask(() => {
        const start = cursor, n = Math.max(0, Math.min(CHUNK, total - cursor)); cursor += n;
        const { l, r } = ramp(track, start, n);
        state.served.push({ epoch: m.epoch, start, n });
        w.emit({ type: 'chunk', epoch: m.epoch, start, l, r, done: cursor >= total, concealed: 0 });
      });
    }
  };
  return state;
}
