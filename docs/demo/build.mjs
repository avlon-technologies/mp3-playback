// Builds the promo end to end from the editable sources in docs/demo/. Steps (each can be run alone):
//   node docs/demo/build.mjs audio     synthetic demo track + local SAPI narration (needs python, ffmpeg, PowerShell)
//   node docs/demo/build.mjs capture   record the real app for scene 2 (needs `node server.mjs` running)
//   node docs/demo/build.mjs render    render the animated scenes 1, 3 and 4 from the SVG assets (movie/*.js)
//   node docs/demo/build.mjs mix       mix narration + the app's own audio (decoded by OUR decoder) + chorus bed
//   node docs/demo/build.mjs assemble  cross-fade scenes, mux audio and captions -> docs/demo/promo.mp4, captions.vtt, transcript.md
//   node docs/demo/build.mjs all
// ffmpeg is a build tool here (video/audio encoding); path: .tools/ffmpeg.exe or FFMPEG env.
import { spawnSync, spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { plan, OUT } from './plan.mjs';
import { Mp3File, decodeAll } from '../../src/decoder/mp3file.js';

const FF = process.env.FFMPEG || '.tools/ffmpeg.exe';
const FPS = 24;
const step = process.argv[2] || 'all';
const run = (cmd, args, opts = {}) => { const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 30, ...opts }); if (r.status !== 0) throw new Error(`${cmd} ${args.slice(0, 6).join(' ')} failed: ${r.stderr || r.stdout}`); return r; };
mkdirSync(OUT, { recursive: true });

async function audio() {
  run('python', ['docs/demo/make-demo-audio.py', FF]);
  run('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'docs/demo/tts.ps1']);
}

async function render() {
  const P = plan();
  const asset = (n) => readFileSync(`docs/demo/assets/${n}.svg`, 'utf8');
  const stillB64 = readFileSync(`${OUT}/app-still.png`).toString('base64');
  const timing = { s1: P.s1, s1_len: P.s1_len, s3: P.s3, s3_len: P.s3_len, s4: P.s4, s4_len: P.s4_len };
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#000}svg{display:block}</style></head><body>
<svg id="stage" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720"></svg>
<script>window.ASSETS=${JSON.stringify({ bg: asset('office-bg'), marta: asset('marta'), laptop: asset('laptop'), props: asset('props') })};window.TIMING=${JSON.stringify(timing)};window.APP_STILL='data:image/png;base64,${stillB64}';</script>
<script>${readFileSync('docs/demo/movie/compose.js', 'utf8')}</script>
<script>${readFileSync('docs/demo/movie/movie.js', 'utf8')}</script></body></html>`;
  writeFileSync(`${OUT}/movie.html`, html);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + process.cwd().replace(/\\/g, '/') + '/' + OUT + '/movie.html');
  for (const [scene, len] of [['s1', P.s1_len], ['s3', P.s3_len], ['s4', P.s4_len]]) {
    const frames = Math.round(len * FPS);
    if (process.env.STILLS_ONLY) { for (const f of [0.1, 0.3, 0.5, 0.7, 0.85, 0.97]) { await page.evaluate(([s, t]) => window.render(s, t), [scene, len * f]); await page.screenshot({ path: `${OUT}/still-${scene}-${Math.round(f * 100)}.png` }); } if (errs.length) console.log('page errors', errs); continue; }
    const ff = spawn(FF, ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', `${OUT}/${scene}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((r) => ff.on('close', r));
    for (let i = 0; i < frames; i++) {
      await page.evaluate(([s, t]) => window.render(s, t), [scene, i / FPS]);
      if (errs.length) throw new Error('page error: ' + errs[0]);
      const png = await page.screenshot({ type: 'png' });
      if (!ff.stdin.write(png)) await new Promise((r) => ff.stdin.once('drain', r));
    }
    ff.stdin.end(); await done;
    console.log(`rendered ${scene}: ${frames} frames`);
    if (process.env.STILLS) for (const f of [0.25, 0.5, 0.75, 0.97]) { await page.evaluate(([s, t]) => window.render(s, t), [scene, len * f]); await page.screenshot({ path: `${OUT}/still-${scene}-${Math.round(f * 100)}.png` }); }
  }
  await browser.close();
}

function readF32(cmdArgs) { const r = spawnSync(FF, cmdArgs, { maxBuffer: 1 << 30 }); if (r.status !== 0) throw new Error(String(r.stderr)); return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.length)); }
function writeWav(path, chans, rate) {
  const n = chans[0].length, nc = chans.length, buf = Buffer.alloc(44 + n * nc * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * nc * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(nc, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * nc * 2, 28); buf.writeUInt16LE(nc * 2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * nc * 2, 40);
  for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, chans[c][i])) * 32767), 44 + (i * nc + c) * 2);
  writeFileSync(path, buf);
}

async function mix() {
  const P = plan(); const R = 48000;
  const total = Math.ceil((P.total + 0.5) * R);
  const L = new Float32Array(total), Rr = new Float32Array(total);
  const add = (arrL, arrR, startSec, gain) => { const s0 = Math.round(startSec * R); for (let i = 0; i < arrL.length && s0 + i < total; i++) { if (s0 + i < 0) continue; L[s0 + i] += arrL[i] * gain; Rr[s0 + i] += arrR[i] * gain; } };
  // 1. bed from the real app recording: replay exactly what the app played, decoded by OUR decoder
  const bytes = new Uint8Array(readFileSync(`${OUT}/rehearsal-take3.mp3`));
  const dec = decodeAll(bytes); const sr = dec.sampleRate;
  const ev = JSON.parse(readFileSync(`${OUT}/s2-events.json`, 'utf8'));
  const runs = []; let cur = null;
  for (const [ms, state, pos] of ev.samples) {
    const t = ms / 1000;
    if (state === 'playing') {
      if (cur && Math.abs((pos - cur.pos0) - (t - cur.t0)) < 0.25) { cur.t1 = t; cur.pos1 = pos; }
      else { if (cur) runs.push(cur); cur = { t0: t, pos0: pos, t1: t, pos1: pos }; }
    } else if (cur) { runs.push(cur); cur = null; }
  }
  if (cur) runs.push(cur);
  const used = runs.filter((r) => r.t1 - r.t0 > 0.15);
  // events record sample times relative to page load (window.__t0); scene time 0 = tMark which is ~ the same instant (within 0.1 s)
  const bed = { l: new Float32Array(total), r: new Float32Array(total) };
  void bed;
  const sceneStart = P.off.s2;
  const ramp = Math.round(0.01 * sr);
  const lens = [];
  for (const r of used) {
    const n = Math.round((r.t1 - r.t0) * sr), s0 = Math.round(r.pos0 * sr);
    const l = new Float32Array(n), rr = new Float32Array(n);
    for (let i = 0; i < n; i++) { const g = Math.min(1, i / ramp, (n - i) / ramp); l[i] = (dec.channels[0][s0 + i] || 0) * g; rr[i] = ((dec.channels[1] || dec.channels[0])[s0 + i] || 0) * g; }
    // resample 44.1 -> 48 kHz by linear interpolation of this short segment (bed only, level -10 dB under the voice)
    const n48 = Math.round(n * R / sr), l48 = new Float32Array(n48), r48 = new Float32Array(n48);
    for (let i = 0; i < n48; i++) { const x = i * sr / R, k = Math.floor(x), f = x - k; l48[i] = l[k] * (1 - f) + (l[k + 1] || 0) * f; r48[i] = rr[k] * (1 - f) + (rr[k + 1] || 0) * f; }
    add(l48, r48, sceneStart + r.t0, 0.32); lens.push([+r.t0.toFixed(2), +r.t1.toFixed(2), +r.pos0.toFixed(2)]);
  }
  console.log('bed runs (scene s, scene e, track pos):', JSON.stringify(lens));
  // 2. scene 3 bed: the chorus (38 s on) from our decoder, fading in/out
  {
    const len = P.s3_len + 0.2, n = Math.round(len * sr), s0 = Math.round(38 * sr);
    const n48 = Math.round(n * R / sr), l48 = new Float32Array(n48), r48 = new Float32Array(n48);
    for (let i = 0; i < n48; i++) { const x = i * sr / R, k = Math.floor(x), f = x - k; const g = Math.min(1, i / (0.4 * R), (n48 - i) / (1.2 * R)); const a = (c) => (dec.channels[c] || dec.channels[0]); l48[i] = (a(0)[s0 + k] * (1 - f) + a(0)[s0 + k + 1] * f) * g; r48[i] = (a(1)[s0 + k] * (1 - f) + a(1)[s0 + k + 1] * f) * g; }
    add(l48, r48, P.off.s3, 0.3);
  }
  // 3. narration (local SAPI voice), each sentence placed at its measured start time
  for (const s of P.sentences) {
    const f = readF32(['-v', 'error', '-i', `${OUT}/tts/${String(s.n).padStart(2, '0')}.wav`, '-ar', String(R), '-ac', '1', '-f', 'f32le', '-']);
    add(f, f, s.start, 1.0);
  }
  let peak = 0; for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(Rr[i]));
  const norm = peak > 0.95 ? 0.95 / peak : 1;
  for (let i = 0; i < total; i++) { L[i] *= norm; Rr[i] *= norm; }
  writeWav(`${OUT}/mix.wav`, [L, Rr], R);
  console.log('mix peak', peak.toFixed(3), 'normalised x', norm.toFixed(3), 'seconds', (total / R).toFixed(1));
}

function vttTime(t) { const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`; }

async function assemble() {
  const P = plan();
  const ev = JSON.parse(readFileSync(`${OUT}/s2-events.json`, 'utf8'));
  // scene 2: cut the recording so that video time 0 == the capture's scene time 0
  run(FF, ['-nostdin', '-y', '-v', 'error', '-ss', String(ev.videoOffsetSeconds), '-t', String(P.s2_len), '-i', `${OUT}/s2.webm`, '-vf', `fps=${FPS},scale=1280:720,format=yuv420p`, '-an', '-c:v', 'libx264', '-crf', '17', `${OUT}/s2.mp4`]);
  const X = P.xfade;
  // 1. cross-fade scene 1 -> 2 -> 3 (video only), then append the title card (scene 3 fades to the title colour itself)
  run(FF, ['-nostdin', '-y', '-v', 'error', '-i', `${OUT}/s1.mp4`, '-i', `${OUT}/s2.mp4`, '-i', `${OUT}/s3.mp4`,
    '-filter_complex', `[0:v][1:v]xfade=transition=fade:duration=${X}:offset=${P.off.s2.toFixed(3)}[a];[a][2:v]xfade=transition=fade:duration=${X}:offset=${P.off.s3.toFixed(3)}[v]`,
    '-map', '[v]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-pix_fmt', 'yuv420p', '-r', String(FPS), `${OUT}/v123.mp4`]);
  writeFileSync(`${OUT}/concat.txt`, [`file 'v123.mp4'`, `file 's4.mp4'`].join(String.fromCharCode(10)) + String.fromCharCode(10));
  run(FF, ['-nostdin', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', `${OUT}/concat.txt`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS), `${OUT}/video.mp4`]);
  // captions
  let vtt = 'WEBVTT' + String.fromCharCode(10, 10);
  P.sentences.forEach((s, i) => { vtt += [String(i + 1), `${vttTime(s.start)} --> ${vttTime(s.start + s.dur)}`, s.text, '', ''].join(String.fromCharCode(10)); });
  writeFileSync('docs/demo/captions.vtt', vtt);
  // 2. mux video + mixed audio (AAC) + soft subtitles
  run(FF, ['-nostdin', '-y', '-v', 'error', '-i', `${OUT}/video.mp4`, '-i', `${OUT}/mix.wav`, '-i', 'docs/demo/captions.vtt',
    '-map', '0:v', '-map', '1:a', '-map', '2:s', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=eng',
    '-metadata', 'title=mp3-playback promo', '-movflags', '+faststart', '-shortest', 'docs/demo/promo.mp4']);
  // transcript
  let tr = '# Promo transcript\n\nNarration is synthesised locally (Windows SAPI, voice "Microsoft Zira Desktop"). Scene descriptions are in `storyboard.md`.\n\n';
  const titles = { s1: 'Beat 1 - the problem', s2: 'Beat 2 - the real app', s3: 'Beat 3 - what changed', s4: 'Beat 4 - the name' };
  let last = '';
  for (const s of P.sentences) { if (s.scene !== last) { tr += `\n## ${titles[s.scene]}\n\n`; last = s.scene; } tr += `- [${vttTime(s.start).slice(3, 11)}] ${s.text}\n`; }
  writeFileSync('docs/demo/transcript.md', tr);
  console.log('assembled docs/demo/promo.mp4, total planned', P.total.toFixed(1), 's');
}

if (step === 'audio' || step === 'all') await audio();
if (step === 'capture' || step === 'all') run('node', ['docs/demo/capture.mjs'], { stdio: 'inherit' });
if (step === 'render' || step === 'all') await render();
if (step === 'mix' || step === 'all') await mix();
if (step === 'assemble' || step === 'all') await assemble();
void copyFileSync; void Mp3File;
