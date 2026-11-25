// OS-level audio evidence: WASAPI loopback recording of the real output device while the app plays through Chrome.
// Segments: play from start, pause (silence), resume (continues), seek via the seek bar (audio from the target).
// Usage: node server.mjs --test-hooks ; node tools/e2e/os-loopback.mjs   -> out/loopback.wav(.json/.analysis.json)
import { spawn, spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { launch, snap, sleep, waitFor } from './harness.mjs';

const MP3 = 'testdata/real/amethyst_to_be_free.mp3';
mkdirSync('out', { recursive: true });
const rec = spawn('python', ['tools/e2e/loopback.py', 'record', '24', 'out/loopback.wav'], { stdio: ['ignore', 'pipe', 'inherit'] });
let recOut = ''; rec.stdout.on('data', (d) => { recOut += d; process.stdout.write(d); });
const recDone = new Promise((r) => rec.on('close', r));
while (!recOut.includes('READY')) await sleep(100);
await sleep(1000);

const { browser, page } = await launch({});
const segments = [];
const now = () => Date.now();


let cur = null;
async function begin(name, kind, searchSeconds = 1.5) { await sleep(300); const st = await snap(page); cur = { name, kind, startMs: now(), refStartSeconds: st.position, searchSeconds }; }
function end() { cur.endMs = now(); segments.push(cur); cur = null; }

await page.setInputFiles('#file-input', MP3);
await waitFor(page, (s) => s.state === 'playing' && s.position > 0.3, 'playing');
await begin('play-from-start', 'audio', 3);
await sleep(4500); end();
await page.click('#play');                                  // pause
await begin('paused', 'silence');
const heldPos = (await snap(page)).position;
await sleep(2200); end();
await page.click('#play');                                  // resume
await begin('resumed', 'audio');
await sleep(4000); end();
// seek to 50 % by clicking the slider
const box = await page.locator('#seek').boundingBox();
await page.mouse.click(box.x + 11 + (box.width - 22) * 0.5, box.y + box.height / 2);
await begin('after-seek-50pct', 'audio');
const sSeek = await snap(page);
await sleep(4500); end();
await page.screenshot({ path: 'out/shots/loopback-playing.png' });
writeFileSync('out/loopback-marks.json', JSON.stringify({ file: MP3, heldPos: typeof heldPos !== 'undefined' ? heldPos : null, seekTarget: sSeek.duration * 0.5, segments, note: 'refStartSeconds = reference-track position of the segment start (from the app position display)' }, null, 1));
await browser.close();
await recDone;
const an = spawnSync('python', ['tools/e2e/loopback.py', 'analyze', 'out/loopback.wav', 'out/loopback-marks.json', MP3, resolve('.tools/ffmpeg.exe')], { encoding: 'utf8' });
console.log(an.stdout, an.stderr);
