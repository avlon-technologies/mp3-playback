// Audio output side: receives decoded PCM (from our decoder) and writes it to the Web Audio graph's output.
// This is PCM output only; no decoding happens here. The optional equalizer is applied here too, to the decoded samples,
// with our own biquad filters (not a platform filter node), so the output tap still sees exactly what is handed to the device.

const EQ_FREQS = [31.25, 62.5, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]; // same bands as web/equalizer.js
const EQ_Q = 1.41;        // one-octave peaking bands
const EQ_MAX_DB = 12;
const EQ_SLEW_DB = 1.5;   // largest gain change per render quantum: a 12 dB move takes about 25 ms, so changes do not click

// Ten peaking biquads in series (RBJ cookbook), transposed direct form II. All gains at 0 dB = bypass: samples pass untouched.
class Equalizer {
  constructor(rate) {
    this.rate = rate;
    this.n = EQ_FREQS.length;
    this.target = new Float64Array(this.n); this.cur = new Float64Array(this.n);
    this.coef = new Float64Array(this.n * 5);   // b0 b1 b2 a1 a2 per band (a0 normalised to 1)
    this.zl = new Float64Array(this.n * 2); this.zr = new Float64Array(this.n * 2);
    this.bands = [];                            // indices of the bands that currently change the signal
    this.pre = 1;                               // headroom so that the loudest boosted frequency stays at unity gain
    this.active = false;
  }
  set(gains) {
    for (let k = 0; k < this.n; k++) { const g = Number(gains && gains[k]); this.target[k] = Number.isFinite(g) ? Math.max(-EQ_MAX_DB, Math.min(EQ_MAX_DB, g)) : 0; }
  }
  reset() { this.zl.fill(0); this.zr.fill(0); }
  /** Once per render quantum: move the gains towards their targets and redesign the filters if they moved. */
  step() {
    let moved = false;
    for (let k = 0; k < this.n; k++) {
      const d = this.target[k] - this.cur[k];
      if (d !== 0) { moved = true; this.cur[k] += Math.max(-EQ_SLEW_DB, Math.min(EQ_SLEW_DB, d)); }
    }
    if (moved) this.design();
  }
  design() {
    this.bands = [];
    for (let k = 0; k < this.n; k++) {
      if (this.cur[k] === 0 || EQ_FREQS[k] >= this.rate * 0.45) continue; // flat band, or a band the sample rate cannot carry
      const A = Math.pow(10, this.cur[k] / 40), w = 2 * Math.PI * EQ_FREQS[k] / this.rate;
      const alpha = Math.sin(w) / (2 * EQ_Q), cs = Math.cos(w), a0 = 1 + alpha / A, o = k * 5;
      this.coef[o] = (1 + alpha * A) / a0; this.coef[o + 1] = (-2 * cs) / a0; this.coef[o + 2] = (1 - alpha * A) / a0;
      this.coef[o + 3] = (-2 * cs) / a0; this.coef[o + 4] = (1 - alpha / A) / a0;
      this.bands.push(k);
    }
    const was = this.active;
    this.active = this.bands.length > 0;
    if (was && !this.active) this.reset();
    // headroom: the peak of the combined magnitude response, sampled at the band centres and on a log frequency grid
    let peak = 1;
    const top = Math.min(20000, this.rate * 0.49);
    for (let i = 0; i < 64 + this.n && this.active; i++) {
      const w = 2 * Math.PI * (i < 64 ? 20 * Math.pow(top / 20, i / 63) : Math.min(top, EQ_FREQS[i - 64])) / this.rate, c1 = Math.cos(w), c2 = Math.cos(2 * w);
      let m = 1;
      for (const k of this.bands) {
        const o = k * 5, b0 = this.coef[o], b1 = this.coef[o + 1], b2 = this.coef[o + 2], a1 = this.coef[o + 3], a2 = this.coef[o + 4];
        m *= (b0 * b0 + b1 * b1 + b2 * b2 + 2 * (b0 * b1 + b1 * b2) * c1 + 2 * b0 * b2 * c2) / (1 + a1 * a1 + a2 * a2 + 2 * (a1 + a1 * a2) * c1 + 2 * a2 * c2);
      }
      if (m > peak) peak = m;
    }
    this.pre = 1 / Math.sqrt(peak);
  }
  run(x, z) {
    x *= this.pre;
    const c = this.coef;
    for (let j = 0; j < this.bands.length; j++) {
      const k = this.bands[j], o = k * 5, s = k * 2;
      const y = c[o] * x + z[s];
      z[s] = c[o + 1] * x - c[o + 3] * y + z[s + 1];
      z[s + 1] = c[o + 2] * x - c[o + 4] * y;
      x = y;
    }
    return x;
  }
}

class PcmPlayer extends AudioWorkletProcessor {
  constructor() {
    super();
    this.q = []; this.epoch = 0; this.playing = false; this.gain = 0; this.pos = 0; this.total = 0;
    this.eof = false; this.ended = false; this.pauseAck = false; this.underrun = false; this.underruns = 0; this.tick = 0; this.consumedTotal = 0;
    this.eq = new Equalizer(sampleRate);
    this.vol = 1; this.volTarget = 1;   // linear output gain set by the volume control; 1 leaves the samples untouched
    this.port.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'chunk') { if (m.epoch === this.epoch) this.q.push({ start: m.start, l: m.l, r: m.r, n: m.l.length, i: 0 }); }
      else if (m.type === 'flush') { this.epoch = m.epoch; this.q = []; this.pos = m.position; this.total = m.total; this.eof = false; this.ended = false; this.eq.reset(); if (!this.playing) this.gain = 0; /* a paused output must not play the new audio while its pause fade finishes */ this.post('flushed'); }
      else if (m.type === 'eof') { if (m.epoch === this.epoch) this.eof = true; }
      else if (m.type === 'play') { this.playing = true; this.ended = false; this.pauseAck = false; }
      else if (m.type === 'pause') { this.playing = false; this.pauseAck = true; }
      else if (m.type === 'eq') { this.eq.set(m.gains); }
      else if (m.type === 'volume') { const g = Number(m.gain); this.volTarget = Number.isFinite(g) ? Math.max(0, Math.min(1, g)) : 1; }
    };
  }
  post(type, extra) {
    let buffered = 0; for (const c of this.q) buffered += c.n - c.i;
    this.port.postMessage({ type, epoch: this.epoch, pos: this.pos, playing: this.playing, buffered, underrun: this.underrun, underruns: this.underruns, consumed: this.consumedTotal, ctxFrame: currentFrame, ...extra });
  }
  process(inputs, outputs) {
    const out = outputs[0];
    const L = out[0], R = out[1] || null;
    const n = L.length;
    const step = 1 / (sampleRate * 0.005); // 5 ms fade avoids clicks on pause/resume
    const eq = this.eq; eq.step();
    const vstep = 1 / (sampleRate * 0.03); // volume changes glide over at most 30 ms
    for (let i = 0; i < n; i++) {
      const target = this.playing ? 1 : 0;
      if (this.gain < target) this.gain = Math.min(target, this.gain + step);
      else if (this.gain > target) this.gain = Math.max(target, this.gain - step);
      if (this.vol < this.volTarget) this.vol = Math.min(this.volTarget, this.vol + vstep);
      else if (this.vol > this.volTarget) this.vol = Math.max(this.volTarget, this.vol - vstep);
      let l = 0, r = 0;
      if (this.gain > 0) {
        let c = this.q[0];
        while (c && c.i >= c.n) { this.q.shift(); c = this.q[0]; }
        if (c) {
          l = c.l[c.i]; r = c.r ? c.r[c.i] : l;
          if (eq.active) { l = eq.run(l, eq.zl); r = c.r ? eq.run(r, eq.zr) : l; }
          l = (l > 1 ? 1 : l < -1 ? -1 : l) * this.gain; r = (r > 1 ? 1 : r < -1 ? -1 : r) * this.gain;
          if (this.vol !== 1) { l *= this.vol; r *= this.vol; }
          c.i++; this.pos = c.start + c.i; this.consumedTotal++; this.underrun = false;
        } else if (this.eof) {
          if (!this.ended) { this.ended = true; this.playing = false; this.pos = this.total; this.post('ended'); }
        } else if (!this.underrun) { this.underrun = true; this.underruns++; }
      }
      L[i] = l; if (R) R[i] = r;
    }
    if (this.pauseAck && this.gain === 0) { this.pauseAck = false; this.post('paused'); }
    if (++this.tick >= 8) { this.tick = 0; this.post('pos'); }
    return true;
  }
}
registerProcessor('pcm-player', PcmPlayer);

// Transparent tap on the last node before the destination: records exactly what is handed to the device.
class OutputTap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.armed = false; this.l = []; this.r = []; this.count = 0; this.startFrame = 0;
    // the most recent samples handed to the device (mono mix), for the spectrum analyzer display; sent only when asked for
    this.ring = new Float32Array(4096); this.ringAt = 0;
    this.port.onmessage = (e) => {
      if (e.data.type === 'peek') {
        const n = this.ring.length, w = new Float32Array(n);
        w.set(this.ring.subarray(this.ringAt)); w.set(this.ring.subarray(0, this.ringAt), n - this.ringAt);
        this.port.postMessage({ type: 'window', samples: w, sampleRate }, [w.buffer]);
      }
      else if (e.data.type === 'arm') { this.armed = true; this.l = []; this.r = []; this.count = 0; this.startFrame = currentFrame; }
      else if (e.data.type === 'disarm') {
        this.armed = false;
        const l = new Float32Array(this.count), r = new Float32Array(this.count); let o = 0;
        for (let k = 0; k < this.l.length; k++) { l.set(this.l[k], o); r.set(this.r[k], o); o += this.l[k].length; }
        this.port.postMessage({ type: 'capture', l, r, startFrame: this.startFrame, sampleRate }, [l.buffer, r.buffer]);
        this.l = []; this.r = [];
      }
    };
  }
  process(inputs, outputs) {
    const inp = inputs[0], out = outputs[0];
    if (inp && inp[0]) {
      for (let c = 0; c < out.length; c++) out[c].set(inp[Math.min(c, inp.length - 1)]);
      const L = inp[0], R = inp[1] || inp[0], ring = this.ring, n = ring.length;
      for (let i = 0; i < L.length; i++) { ring[this.ringAt] = (L[i] + R[i]) * 0.5; this.ringAt = (this.ringAt + 1) % n; }
      if (this.armed && this.count < sampleRate * 120) {
        this.l.push(inp[0].slice()); this.r.push((inp[1] || inp[0]).slice()); this.count += inp[0].length;
      }
    }
    return true;
  }
}
registerProcessor('output-tap', OutputTap);
