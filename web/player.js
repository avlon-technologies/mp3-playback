// Player: orchestrates the decoder worker (our MP3 decoder) and the AudioWorklet PCM output.
// States: idle | loading | ready | playing | paused | ended.  Failed opens never disturb the current track.

import { resolveEqualizer } from './equalizer.js';
import { spectrumDb } from './spectrum.js';

const READ_FRAMES = 12;        // frames per decode request (~0.3 s at 44.1 kHz stereo)
const TARGET_BUFFER_S = 1.5;   // keep this much decoded audio queued in the worklet

export class Player extends EventTarget {
  constructor() {
    super();
    this.state = 'idle';
    this.info = null; this.fileName = ''; this.error = null;
    this.pos = 0;                 // samples (of the current track) handed to the output so far
    this.total = 0;
    this.epoch = 0;
    this.ctx = null; this.node = null; this.tap = null; this._window = null; this._spectrum = null;
    this.worker = null; this.overviewWorker = null; this.overview = null;
    this.reading = false; this.atEof = false; this.bufferedEnd = 0;
    this.concealed = 0; this.underruns = 0; this.lastReport = null;
    this._ids = 0; this._pending = new Map(); this._trackSeq = 0;
    this._captureWaiters = [];
    this.log = [];
    this.eq = resolveEqualizer();  // { preset, gains[10] in dB }; applied in the output worklet
    this.volume = 1;               // slider position 0..1; the output gain is its square (closer to how loudness is heard)
  }

  get sampleRate() { return this.info ? this.info.sampleRate : 44100; }
  get position() { return this.total ? this.pos / this.sampleRate : 0; }
  get duration() { return this.info ? this.info.duration : 0; }

  snapshot() {
    return {
      state: this.state, position: this.position, duration: this.duration, info: this.info, fileName: this.fileName,
      error: this.error, concealed: this.concealed, underruns: this.underruns, overview: this.overview,
      eq: { preset: this.eq.preset, gains: this.eq.gains.slice() }, volume: this.volume,
    };
  }
  _emit() { this.dispatchEvent(new CustomEvent('change', { detail: this.snapshot() })); }
  _set(patch) { Object.assign(this, patch); this._emit(); }
  _note(msg) { this.log.push([performance.now() | 0, msg]); if (this.log.length > 200) this.log.shift(); }

  // ---- audio graph --------------------------------------------------------
  async _ensureAudio(sampleRate) {
    if (this.ctx && this.ctx.sampleRate !== sampleRate) {
      try { this.node.disconnect(); } catch { /* already gone */ }
      await this.ctx.close();
      this.ctx = null; this._window = null;
    }
    if (!this.ctx) {
      this.ctx = new AudioContext({ sampleRate, latencyHint: 'interactive' });
      await this.ctx.audioWorklet.addModule('/pcm-worklet.js');
      this.node = new AudioWorkletNode(this.ctx, 'pcm-player', { numberOfInputs: 0, outputChannelCount: [2] });
      this.tap = new AudioWorkletNode(this.ctx, 'output-tap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
      this.node.connect(this.tap);
      this.tap.connect(this.ctx.destination);
      this.node.port.onmessage = (e) => this._onWorklet(e.data);
      this.tap.port.onmessage = (e) => { if (e.data.type === 'window') this._window = e.data; else if (e.data.type === 'capture') { const w = this._captureWaiters.shift(); if (w) w(e.data); } };
      this.node.port.postMessage({ type: 'eq', gains: this.eq.gains });
      this.node.port.postMessage({ type: 'volume', gain: this.volume * this.volume });
    }
  }

  _onWorklet(m) {
    if (m.epoch !== this.epoch) return; // stale message from before the latest seek/open
    this.lastReport = m;
    this.pos = m.pos; this.underruns = m.underruns;
    if (m.type === 'ended') { this._note('ended'); this._set({ state: 'ended', pos: this.total }); return; }
    if (m.type === 'paused') { this._note('paused at ' + m.pos); this._emit(); return; }
    this._requestMore();
    if (m.type === 'pos' && this.state === 'playing') this._emit();
  }

  // ---- decode requests ---------------------------------------------------------
  _requestMore() {
    if (!this.worker || this.reading || this.atEof || !this.info) return;
    if (this.bufferedEnd - this.pos > TARGET_BUFFER_S * this.sampleRate) return;
    this.reading = true;
    this.worker.postMessage({ type: 'read', epoch: this.epoch, frames: READ_FRAMES });
  }

  _onWorker(m) {
    if (m.type === 'chunk') {
      if (m.epoch !== this.epoch) return;
      this.reading = false;
      this.concealed = m.concealed;
      if (m.l.length) {
        this.node.port.postMessage({ type: 'chunk', epoch: m.epoch, start: m.start, l: m.l, r: m.r }, m.r ? [m.l.buffer, m.r.buffer] : [m.l.buffer]);
        this.bufferedEnd = m.start + m.l.length;
      }
      if (m.done) { this.atEof = true; this.node.port.postMessage({ type: 'eof', epoch: m.epoch }); }
      else this._requestMore();
    }
  }

  _call(worker, msg, transfer) {
    const id = ++this._ids;
    return new Promise((resolve, reject) => {
      this._pending.set(id, { resolve, reject });
      worker.postMessage({ ...msg, id }, transfer || []);
    });
  }

  // ---- public API ----------------------------------------------------------
  /** Open a File. On failure the current track (if any) keeps playing and `error` is set. */
  async open(file) {
    const seq = ++this._trackSeq;
    this.error = null;
    const wasState = this.state;
    if (this.state === 'idle') this.state = 'loading';
    this._emit();
    let worker;
    try {
      const buffer = await file.arrayBuffer();
      if (seq !== this._trackSeq) return;
      const overviewCopy = buffer.slice(0); // for the background loudness overview
      worker = new Worker('/decoder-worker.js', { type: 'module' });
      worker.onmessage = (e) => {
        const m = e.data;
        if (m.id && this._pending.has(m.id)) {
          const p = this._pending.get(m.id); this._pending.delete(m.id);
          if (m.type === 'error') { const err = new Error(m.message); err.code = m.code; p.reject(err); } else p.resolve(m);
        } else if (worker === this.worker) this._onWorker(m);
      };
      worker.onerror = (e) => { const p = [...this._pending.values()]; this._pending.clear(); p.forEach((x) => x.reject(new Error('The decoder could not start: ' + (e.message || 'worker error')))); };
      const opened = await this._call(worker, { type: 'open', buffer }, [buffer]);
      if (seq !== this._trackSeq) { worker.terminate(); return; }
      const info = opened.info;
      await this._ensureAudio(info.sampleRate);
      // Success: only now do we stop the previous track.
      if (this.worker) this.worker.terminate();
      if (this.overviewWorker) this.overviewWorker.terminate();
      this.overview = null;
      this.overviewWorker = new Worker('/overview-worker.js', { type: 'module' });
      this.overviewWorker.onmessage = (ev) => { const o = ev.data; if (o.type === 'progress' || o.type === 'done') { this.overview = { rms: o.rms, fraction: o.fraction }; this._emit(); } };
      this.overviewWorker.postMessage({ type: 'overview', buffer: overviewCopy }, [overviewCopy]);
      this.node.port.postMessage({ type: 'pause' });
      this.worker = worker;
      this.epoch++;
      this.info = info; this.fileName = file.name; this.total = info.totalSamples; this.pos = 0;
      this.bufferedEnd = 0; this.atEof = false; this.reading = false; this.concealed = 0; this.underruns = 0;
      this.node.port.postMessage({ type: 'flush', epoch: this.epoch, position: 0, total: this.total });
      this._note('opened ' + file.name);
      this._set({ state: 'paused' });
      this._requestMore();
      await this.play();
    } catch (err) {
      if (worker && worker !== this.worker) worker.terminate();
      if (seq !== this._trackSeq) return;
      const code = err.code || 'internal';
      this._note('open failed: ' + err.message);
      this.error = { message: err.message, code, fileName: file.name };
      this.state = wasState === 'loading' ? (this.info ? 'paused' : 'idle') : wasState;
      this._emit();
    }
  }

  async play() {
    if (!this.info) return;
    if (this.state === 'ended' || this.pos >= this.total) await this.seek(0, { keepState: true });
    try { await this.ctx.resume(); } catch { /* may need a user gesture; state reflects reality below */ }
    this.node.port.postMessage({ type: 'play' });
    this._note('play at ' + this.pos);
    this._set({ state: 'playing' });
  }

  pause() {
    if (this.state !== 'playing') return;
    this.node.port.postMessage({ type: 'pause' });
    this._note('pause requested at ' + this.pos);
    this._set({ state: 'paused' });
  }

  toggle() { return this.state === 'playing' ? this.pause() : this.play(); }

  /** Seek to `seconds`. Keeps playing/paused. After the end, seeking leaves the player paused at the new position. */
  async seek(seconds, opts = {}) {
    if (!this.info) return;
    const sample = Math.max(0, Math.min(this.total, Math.round(seconds * this.sampleRate)));
    this.epoch++;
    this.pos = sample; this.bufferedEnd = sample; this.atEof = false; this.reading = false;
    this.node.port.postMessage({ type: 'flush', epoch: this.epoch, position: sample, total: this.total });
    this.worker.postMessage({ type: 'seek', epoch: this.epoch, sample });
    this._note('seek to ' + sample);
    const patch = {};
    if (this.state === 'ended' && !opts.keepState) { this.node.port.postMessage({ type: 'pause' }); patch.state = 'paused'; }
    this._set(patch);
    this._requestMore();
  }

  skip(deltaSeconds) { return this.seek(this.position + deltaSeconds); }

  /** Set the equalizer: `{ preset: 'rock' }` or `{ gains: [10 values in dB] }`. Works with or without a track; it does not
   *  touch transport state, position or the queue. */
  /** Set the volume, 0 (silent) to 1 (full, the decoded samples unchanged). Does not touch transport state or position. */
  setVolume(value) {
    const v = Number(value);
    this.volume = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
    if (this.node) this.node.port.postMessage({ type: 'volume', gain: this.volume * this.volume });
    this._emit();
  }

  /** For the analyzer display: the spectrum (dBFS per bin, our own FFT) of the most recent output, with the volume control's
   *  attenuation added back so the display does not shrink as the volume is lowered. Read-only: it never changes playback. Asks
   *  the output tap for a fresh window each call, so the result lags by one call. Null until there is output to analyse. */
  spectrum() {
    if (!this.tap) return null;
    this.tap.port.postMessage({ type: 'peek' });
    const w = this._window;
    if (!w) return null;
    const db = this._spectrum && this._spectrum.length === w.samples.length / 2 ? this._spectrum : (this._spectrum = new Float32Array(w.samples.length / 2));
    spectrumDb(w.samples, db);
    const gain = this.volume * this.volume;
    const lift = gain > 0 ? Math.min(40, -20 * Math.log10(gain)) : 0;
    if (lift > 0) for (let k = 0; k < db.length; k++) db[k] += lift;
    return { sampleRate: w.sampleRate, db };
  }

  setEqualizer(request) {
    this.eq = resolveEqualizer(request);
    if (this.node) this.node.port.postMessage({ type: 'eq', gains: this.eq.gains });
    this._emit();
  }

  // ---- verification helpers (used by the test harness, harmless in normal use) ----
  captureStart() { this.tap.port.postMessage({ type: 'arm' }); }
  captureStop() { return new Promise((r) => { this._captureWaiters.push(r); this.tap.port.postMessage({ type: 'disarm' }); }); }
  async captureStopAndPost(name, extra = {}) {
    const c = await this.captureStop();
    const n = c.l.length, inter = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { inter[2 * i] = c.l[i]; inter[2 * i + 1] = c.r[i]; }
    const meta = { name, frames: n, sampleRate: c.sampleRate, startFrame: c.startFrame, ...extra };
    await fetch('/__capture/' + name + '.f32', { method: 'POST', body: inter });
    await fetch('/__capture/' + name + '.json', { method: 'POST', body: JSON.stringify(meta) });
    return meta;
  }
}
