// Overview worker: decodes the whole file in the background with our decoder and reports a loudness profile
// (one value per bucket) for the seek bar. Purely visual; playback never waits for it.
import { Mp3File } from '/src/decoder/mp3file.js';

const BUCKETS = 480;

self.onmessage = (e) => {
  const m = e.data;
  if (m.type !== 'overview') return;
  try {
    const file = new Mp3File(new Uint8Array(m.buffer));
    const reader = file.createReader();
    reader.seek(0);
    const total = Math.max(1, file.totalSamples);
    const rms = new Float32Array(BUCKETS), cnt = new Float64Array(BUCKETS), sum = new Float64Array(BUCKETS);
    let pos = 0, lastPost = 0;
    for (;;) {
      const r = reader.read(32);
      const l = r.channels[0], rr = r.channels[1] || l;
      for (let i = 0; i < l.length; i++) {
        const b = Math.min(BUCKETS - 1, Math.floor(((r.start + i) / total) * BUCKETS));
        const v = 0.5 * (l[i] + rr[i]);
        sum[b] += v * v; cnt[b]++;
      }
      pos = r.start + l.length;
      if (pos - lastPost > total / 8) {
        lastPost = pos;
        for (let b = 0; b < BUCKETS; b++) rms[b] = cnt[b] ? Math.sqrt(sum[b] / cnt[b]) : 0;
        self.postMessage({ type: 'progress', fraction: Math.min(1, pos / total), rms: rms.slice() });
      }
      if (r.done) break;
    }
    for (let b = 0; b < BUCKETS; b++) rms[b] = cnt[b] ? Math.sqrt(sum[b] / cnt[b]) : 0;
    self.postMessage({ type: 'done', fraction: 1, rms });
  } catch (err) {
    self.postMessage({ type: 'failed', message: err.message });
  }
};
