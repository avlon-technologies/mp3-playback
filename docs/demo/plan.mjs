// Timeline plan for the promo, derived from the MEASURED duration of each synthesised narration sentence (out/demo/tts/NN.wav).
// Everything (capture pacing, animation, audio placement, captions) is computed from this one function.
import { readFileSync } from 'node:fs';

export const OUT = 'out/demo';
export const XFADE = 0.6; // cross-fade between scenes 1->2 and 2->3 (seconds)

export function wavSeconds(path) {
  const b = readFileSync(path);
  let p = 12, rate = 0, ch = 1, bits = 16, data = 0;
  while (p + 8 <= b.length) {
    const id = b.toString('ascii', p, p + 4), size = b.readUInt32LE(p + 4);
    if (id === 'fmt ') { ch = b.readUInt16LE(p + 10); rate = b.readUInt32LE(p + 12); bits = b.readUInt16LE(p + 22); }
    if (id === 'data') { data = size; break; }
    p += 8 + size + (size & 1);
  }
  return data / (rate * ch * (bits / 8));
}

export function plan() {
  const narr = JSON.parse(readFileSync('docs/demo/narration.json', 'utf8'));
  const sentences = [];
  let n = 0;
  for (const sc of narr.scenes) for (const text of sc.sentences) { n++; sentences.push({ n, scene: sc.id, text, dur: wavSeconds(`${OUT}/tts/${String(n).padStart(2, '0')}.wav`) }); }
  const d = (k) => sentences[k - 1].dur;
  const gap = 0.9;
  // scene 1: sentences 1..4
  const s1 = []; let t = 1.2;
  for (let k = 1; k <= 4; k++) { s1.push(t); t += d(k) + gap; }
  const s1_len = s1[3] + d(4) + 2.6;
  // scene 2 (real app recording): sentences 5..9, actions are paced against the voice
  const c5 = 0.8, c6 = c5 + d(5) + 1.3, c7 = c6 + d(6) + 1.3, c8 = c7 + d(7) + 1.5, c9 = c8 + d(8) + 1.3;
  const s2 = [c5, c6, c7, c8, c9];
  const s2_len = c9 + d(9) + 1.6;
  const s2_actions = { choose: c5 + 2.6, pause: c7 + 0.5, play: c8 + 0.8, seek: c9 + 1.4 };
  // scene 3: sentences 10..11
  const s3 = [1.0, 1.0 + d(10) + gap];
  const s3_len = s3[1] + d(11) + 1.8;
  // scene 4: sentence 12
  const s4 = [0.8];
  const s4_len = 0.8 + d(12) + 1.0;
  const off1 = 0, off2 = s1_len - XFADE, off3 = off2 + s2_len - XFADE, off4 = off3 + s3_len;
  const total = off4 + s4_len;
  const abs = [];
  const starts = { s1, s2, s3, s4 }, offs = { s1: off1, s2: off2, s3: off3, s4: off4 };
  for (const s of sentences) { const idx = { s1: 0, s2: 4, s3: 9, s4: 11 }[s.scene]; s.start = offs[s.scene] + starts[s.scene][s.n - 1 - idx]; abs.push(s.start); }
  return { sentences, s1, s2, s3, s4, s1_len, s2_len, s3_len, s4_len, s2_actions, off: offs, total, xfade: XFADE };
}
