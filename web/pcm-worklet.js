// Audio output side: receives decoded PCM (from our decoder) and writes it to the Web Audio graph's output.
// This is PCM output only; no decoding happens here.

class PcmPlayer extends AudioWorkletProcessor {
  constructor() {
    super();
    this.q = []; this.epoch = 0; this.playing = false; this.gain = 0; this.pos = 0; this.total = 0;
    this.eof = false; this.ended = false; this.pauseAck = false; this.underrun = false; this.underruns = 0; this.tick = 0; this.consumedTotal = 0;
    this.port.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'chunk') { if (m.epoch === this.epoch) this.q.push({ start: m.start, l: m.l, r: m.r, n: m.l.length, i: 0 }); }
      else if (m.type === 'flush') { this.epoch = m.epoch; this.q = []; this.pos = m.position; this.total = m.total; this.eof = false; this.ended = false; if (!this.playing) this.gain = 0; /* a paused output must not play the new audio while its pause fade finishes */ this.post('flushed'); }
      else if (m.type === 'eof') { if (m.epoch === this.epoch) this.eof = true; }
      else if (m.type === 'play') { this.playing = true; this.ended = false; this.pauseAck = false; }
      else if (m.type === 'pause') { this.playing = false; this.pauseAck = true; }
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
    for (let i = 0; i < n; i++) {
      const target = this.playing ? 1 : 0;
      if (this.gain < target) this.gain = Math.min(target, this.gain + step);
      else if (this.gain > target) this.gain = Math.max(target, this.gain - step);
      let l = 0, r = 0;
      if (this.gain > 0) {
        let c = this.q[0];
        while (c && c.i >= c.n) { this.q.shift(); c = this.q[0]; }
        if (c) {
          l = c.l[c.i]; r = c.r ? c.r[c.i] : l;
          l = (l > 1 ? 1 : l < -1 ? -1 : l) * this.gain; r = (r > 1 ? 1 : r < -1 ? -1 : r) * this.gain;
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
    this.port.onmessage = (e) => {
      if (e.data.type === 'arm') { this.armed = true; this.l = []; this.r = []; this.count = 0; this.startFrame = currentFrame; }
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
      if (this.armed && this.count < sampleRate * 120) {
        this.l.push(inp[0].slice()); this.r.push((inp[1] || inp[0]).slice()); this.count += inp[0].length;
      }
    }
    return true;
  }
}
registerProcessor('output-tap', OutputTap);
