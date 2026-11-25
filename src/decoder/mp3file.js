// File-level API: open an MP3 byte buffer, expose its format, and decode (or seek-decode) PCM from it.
import { scanFile, Mp3Error, parseLayer3Header } from './header.js';
import { Mp3Decoder } from './decoder.js';

export { Mp3Error };

export class Mp3File {
  /** @param {Uint8Array} bytes  @throws {Mp3Error} when the data is not playable MP3 */
  constructor(bytes, { gapless = true } = {}) {
    this.bytes = bytes;
    const s = scanFile(bytes);
    this.index = s;
    const h = s.header;
    this.header = h;
    this.sampleRate = h.sampleRate;
    this.channels = h.channels; // raised to 2 below if any frame is stereo (mono frames are then played as dual mono)
    this.samplesPerFrame = h.samplesPerFrame;
    this.frameCount = s.offsets.length;
    this.id3 = s.id3;
    this.vbrHeader = s.vbrHeader;
    this.mainBytes = null;
    // Per-frame survey: bitrate range, channel modes in use, joint-stereo flavours
    let min = Infinity, max = 0;
    const modes = new Set();
    let ms = false, intensity = false;
    for (let i = 0; i < this.frameCount; i++) {
      if (s.sizes[i] === 0) { this.concealedFrames = (this.concealedFrames || 0) + 1; continue; }
      const hh = parseLayer3Header(bytes, s.offsets[i]);
      if (!hh) continue;
      min = Math.min(min, hh.bitrate); max = Math.max(max, hh.bitrate);
      modes.add(hh.mode); if (hh.channels > this.channels) this.channels = hh.channels;
      if (hh.mode === 1) { if (hh.modeExt & 2) ms = true; if (hh.modeExt & 1) intensity = true; }
    }
    this.vbr = min !== max || !!(s.vbrHeader && s.vbrHeader.vbr);
    this.bitrateKbps = this.vbr ? null : max;
    this.minBitrate = min; this.maxBitrate = max;
    this.jointMs = ms; this.jointIntensity = intensity;
    this.modeNames = [...modes].sort().map((m) => ['stereo', 'joint stereo', 'dual channel', 'mono'][m]);
    // Gapless trimming from the LAME/Xing tag (decoder delay = encoder delay + 529).
    const lame = s.vbrHeader && s.vbrHeader.lame;
    this.skipStart = 0; this.skipEnd = 0;
    if (gapless && lame && lame.delay + 529 < this.frameCount * this.samplesPerFrame) {
      this.skipStart = lame.delay + 529;
      this.skipEnd = Math.max(0, lame.padding - 529);
    }
    // A Xing/Info/VBRI header states the frame count: fewer real frames means the file is cut off.
    const expected = s.vbrHeader && s.vbrHeader.frames;
    this.truncated = !!(expected && this.frameCount < expected * 0.98);
    this.rawSamples = this.frameCount * this.samplesPerFrame;
    this.totalSamples = Math.max(0, this.rawSamples - this.skipStart - this.skipEnd);
    this.duration = this.totalSamples / this.sampleRate;
    this.modeName = this.modeNames.length > 1 ? this.modeNames.join(' + ') : this.modeNames[0];
  }

  /** Frame to begin decoding at so that `frame` is decoded exactly (bit reservoir + filterbank warm-up). */
  warmupStart(frame) {
    const { sizes, mdbs } = this.index;
    const h = this.header;
    const overhead = 4 + (h.hasCrc ? 2 : 0) + h.sideInfoSize;
    let f = frame, have = 0;
    while (f > 0 && (frame - f < 3 || have < 1022)) {
      f--;
      have += Math.max(0, sizes[f] - overhead);
    }
    void mdbs;
    return f;
  }

  /** Raw frame index for a (trim-adjusted) sample position. */
  frameForSample(sample) {
    const raw = Math.max(0, Math.min(this.totalSamples, sample)) + this.skipStart;
    return Math.min(this.frameCount - 1, Math.floor(raw / this.samplesPerFrame));
  }

  createReader() { return new Mp3Reader(this); }
}

/** Sequential PCM reader with random access (seek) and error concealment. */
export class Mp3Reader {
  constructor(file) {
    this.file = file;
    this.decoder = new Mp3Decoder();
    this.next = 0; // next frame to decode
    this.errors = 0; // concealed frames since creation
  }

  _frame(i) {
    const { offsets, sizes } = this.file.index;
    return this.file.bytes.subarray(offsets[i], offsets[i] + sizes[i]);
  }

  _decode(i) {
    const { offsets, sizes } = this.file.index;
    if (sizes[i] === 0) return this.decoder.concealGap(this.file.header); // placeholder for damaged/missing bytes
    const h = parseLayer3Header(this.file.bytes, offsets[i]) || this.file.header; // per-frame header (padding, mode extension, bitrate)
    return this.decoder.decodeFrame(this._frame(i), h);
  }

  /** Position the reader so the next read starts at trim-adjusted `sample`. Returns the exact start sample of the next read. */
  seek(sample) {
    const f = this.file;
    const frame = f.frameForSample(sample);
    const start = f.warmupStart(frame);
    this.decoder.reset();
    // Warm-up frames are decoded and thrown away.
    for (let i = start; i < frame; i++) this._decode(i);
    this.next = frame;
    // samples to drop at the start of the first read
    this.drop = Math.max(0, Math.min(f.totalSamples, sample) + f.skipStart - frame * f.samplesPerFrame);
    return Math.min(f.totalSamples, sample);
  }

  /** Decode up to `maxFrames` frames. Returns {start, channels: Float32Array[], done} with trim applied. */
  read(maxFrames) {
    const f = this.file, spf = f.samplesPerFrame;
    if (this.drop === undefined) { this.seek(0); }
    const n = Math.min(maxFrames, f.frameCount - this.next);
    if (n <= 0) return { start: f.totalSamples, channels: Array.from({ length: f.channels }, () => new Float32Array(0)), done: true };
    const total = n * spf;
    const chans = Array.from({ length: f.channels }, () => new Float32Array(total));
    for (let i = 0; i < n; i++) {
      const pcm = this._decode(this.next + i);
      if (this.decoder.lastError) this.errors++;
      for (let c = 0; c < f.channels; c++) chans[c].set(pcm[Math.min(c, pcm.length - 1)], i * spf);
    }
    const firstRaw = this.next * spf;
    this.next += n;
    let from = this.drop || 0; this.drop = 0;
    const startSample = firstRaw + from - f.skipStart;
    let to = total;
    const limit = f.totalSamples + f.skipStart - firstRaw; // raw samples allowed in this chunk
    if (limit < to) to = Math.max(from, limit);
    const out = chans.map((c) => c.subarray(from, to));
    return { start: startSample, channels: out, done: this.next >= f.frameCount };
  }
}

/** Decode a whole file (used by tests and tools). */
export function decodeAll(bytes, opts = {}) {
  const file = new Mp3File(bytes, opts);
  const reader = file.createReader();
  reader.seek(0);
  const parts = [];
  for (;;) {
    const r = reader.read(64);
    if (r.channels[0].length) parts.push(r.channels);
    if (r.done) break;
  }
  const chans = [];
  for (let c = 0; c < file.channels; c++) {
    const len = parts.reduce((a, p) => a + p[c].length, 0);
    const arr = new Float32Array(len);
    let o = 0;
    for (const p of parts) { arr.set(p[c], o); o += p[c].length; }
    chans.push(arr);
  }
  return { file, sampleRate: file.sampleRate, channels: chans, concealed: reader.errors };
}
