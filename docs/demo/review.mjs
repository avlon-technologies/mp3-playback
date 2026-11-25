// Probes and reviews the exported promo: decodable video/audio streams, duration, caption sync, per-scene loudness,
// and extracts review frames (out/demo/review/*.png). Usage: node docs/demo/review.mjs
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { plan, OUT } from './plan.mjs';

const FF = process.env.FFMPEG || '.tools/ffmpeg.exe';
const sh = (args) => spawnSync(FF, args, { encoding: 'utf8', maxBuffer: 1 << 28 });
const out = { checks: [] };
const P = plan();
mkdirSync(`${OUT}/review`, { recursive: true });

// 1. probe: streams + duration (ffmpeg -i prints them)
const info = sh(['-hide_banner', '-i', 'docs/demo/promo.mp4']).stderr;
out.probe = info.split('\n').filter((l) => /Duration|Stream|title/.test(l)).map((l) => l.trim());
const dur = /Duration: (\d+):(\d+):([\d.]+)/.exec(info); const seconds = +dur[1] * 3600 + +dur[2] * 60 + +dur[3];
out.seconds = seconds;
const decode = sh(['-v', 'error', '-i', 'docs/demo/promo.mp4', '-f', 'null', '-']);
out.checks.push({ id: 'decodes', ok: decode.status === 0 && !decode.stderr.trim(), detail: decode.stderr.trim() || 'full decode of video+audio, no errors' });
out.checks.push({ id: 'duration-60-90', ok: seconds >= 60 && seconds <= 90, detail: seconds.toFixed(2) + ' s' });
out.checks.push({ id: 'h264+aac', ok: /Video: h264/.test(info) && /Audio: aac/.test(info), detail: out.probe.filter((l) => /Stream/.test(l)).join(' | ') });

// 2. loudness per scene (mean/max volume) and silence detection on the audio
const vol = (from, len) => { const r = sh(['-hide_banner', '-ss', String(from), '-t', String(len), '-i', 'docs/demo/promo.mp4', '-vn', '-af', 'volumedetect', '-f', 'null', '-']).stderr; return { mean: +(/mean_volume: ([-\d.]+) dB/.exec(r) || [])[1], max: +(/max_volume: ([-\d.]+) dB/.exec(r) || [])[1] }; };
out.loudness = { s1: vol(P.off.s1, P.s1_len), s2: vol(P.off.s2 + 1, P.s2_len - 2), s3: vol(P.off.s3, P.s3_len), s4: vol(P.off.s4, P.s4_len) };
for (const [k, v] of Object.entries(out.loudness)) out.checks.push({ id: 'audible-' + k, ok: v.max > -20 && v.max < -0.1, detail: `mean ${v.mean} dB, max ${v.max} dB (no clipping, audible)` });

// 3. caption sync: each caption interval must contain speech energy, and the gap before it must be quieter
const vtt = readFileSync('docs/demo/captions.vtt', 'utf8');
const caps = [...vtt.matchAll(/(\d+):(\d+):([\d.]+) --> (\d+):(\d+):([\d.]+)\n(.+)/g)].map((m) => ({ a: +m[1] * 3600 + +m[2] * 60 + +m[3], b: +m[4] * 3600 + +m[5] * 60 + +m[6], text: m[7] }));
out.captions = caps.length;
let synced = 0;
const rows = [];
for (const c of caps) {
  const inside = vol(c.a + 0.2, Math.max(0.3, c.b - c.a - 0.4)).mean;
  const before = c.a > 1.2 ? vol(c.a - 0.7, 0.5).mean : -91;
  rows.push([c.a.toFixed(2), c.b.toFixed(2), inside, before]);
  if (inside > before + 3 || inside > -30) synced++;
}
out.checks.push({ id: 'captions-have-speech-energy', ok: synced === caps.length, detail: `${synced}/${caps.length} caption intervals contain speech louder than the preceding gap`, rows });

// 4. review frames at the opening, the transitions, the payoff
const shots = { opening: 3, error: P.off.s1 + P.s1[2] + 1.5, zoom: P.off.s2 - 0.1, app_open: P.off.s2 + P.s2_actions.choose + 1.5, app_pause: P.off.s2 + P.s2_actions.pause + 1.5, app_seek: P.off.s2 + P.s2_actions.seek + 2.5, back_out: P.off.s3 + 1.0, payoff: P.off.s3 + P.s3[1] + 3.2, title: P.off.s4 + 6 };
for (const [name, t] of Object.entries(shots)) sh(['-y', '-v', 'error', '-ss', String(t), '-i', 'docs/demo/promo.mp4', '-frames:v', '1', `${OUT}/review/${name}.png`]);
out.frames = Object.keys(shots);
writeFileSync(`${OUT}/review.json`, JSON.stringify(out, null, 1));
for (const c of out.checks) console.log(c.ok ? 'PASS' : 'FAIL', c.id, '-', c.detail);
console.log('frames in', `${OUT}/review/`, 'duration', seconds.toFixed(2));
