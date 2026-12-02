// Spectrum analysis for the analyzer display: our own FFT over the samples the output tap handed to the device.
// Display only: nothing here is on the playback path, and no platform analysis node is used.

export const SPECTRUM_SIZE = 4096;          // samples per analysis window (about 93 ms at 44.1 kHz; 10.8 Hz bins)
export const DB_FLOOR = -120;               // level reported for silence
export const BAND_COUNT = 32;               // bars, log-spaced
export const BAND_LO = 20, BAND_HI = 20000; // Hz, outer edges of the first and last bar

const tables = new Map();
function tablesFor(n) {
  let t = tables.get(n);
  if (!t) {
    const bits = Math.log2(n);
    if (!Number.isInteger(bits)) throw new Error('FFT size must be a power of two');
    const rev = new Uint32Array(n);
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
    const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), win = new Float64Array(n);
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = -Math.sin((2 * Math.PI * i) / n); }
    for (let i = 0; i < n; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n); // Hann
    t = { rev, cos, sin, win, re: new Float64Array(n), im: new Float64Array(n) };
    tables.set(n, t);
  }
  return t;
}

/** Magnitude spectrum in dBFS of a window of samples (length a power of two), Hann-windowed: a full-scale sine centred on a bin
 *  reads 0 dB. Returns `out` (n/2 values, bin k at k * sampleRate / n Hz). */
export function spectrumDb(samples, out = new Float32Array(samples.length / 2)) {
  const n = samples.length, { rev, cos, sin, win, re, im } = tablesFor(n);
  for (let i = 0; i < n; i++) { re[rev[i]] = samples[i] * win[i]; im[rev[i]] = 0; }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1, step = n / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k++) {
        const a = start + k, b = a + half, wr = cos[k * step], wi = sin[k * step];
        const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
  }
  const scale = 4 / n; // Hann coherent gain 0.5, one-sided spectrum
  for (let k = 0; k < n / 2; k++) {
    const m = Math.hypot(re[k], im[k]) * scale;
    out[k] = m > 0 ? Math.max(DB_FLOOR, 20 * Math.log10(m)) : DB_FLOOR;
  }
  return out;
}

/** Edges in Hz of `count` log-spaced bands from lo to hi (count + 1 values). */
export function bandEdges(count = BAND_COUNT, lo = BAND_LO, hi = BAND_HI) {
  return Array.from({ length: count + 1 }, (_, i) => lo * Math.pow(hi / lo, i / count));
}

/** Level of each band in dB: the loudest bin inside it, or for a band narrower than a bin the spectrum read at its centre. */
export function bandLevels(db, sampleRate, edges = bandEdges(), out = new Float32Array(edges.length - 1)) {
  const binHz = sampleRate / (db.length * 2), nyq = sampleRate / 2;
  for (let b = 0; b < out.length; b++) {
    const lo = edges[b], hi = Math.min(edges[b + 1], nyq);
    if (lo >= nyq) { out[b] = DB_FLOOR; continue; }
    const k0 = Math.ceil(lo / binHz), k1 = Math.min(db.length - 1, Math.floor(hi / binHz));
    let v = DB_FLOOR;
    if (k1 >= k0) for (let k = k0; k <= k1; k++) v = Math.max(v, db[k]);
    else {
      const f = Math.sqrt(lo * hi) / binHz, i = Math.min(db.length - 2, Math.floor(f)), t = f - i;
      v = db[i] * (1 - t) + db[i + 1] * t;
    }
    out[b] = v;
  }
  return out;
}
