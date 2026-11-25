// Scene 2 capture: records the REAL app (tested revision) with Playwright video while a scripted user opens the demo file,
// pauses, resumes and clicks the waveform, paced against the narration (docs/demo/plan.mjs).
// Deterministic: synthetic demo track (docs/demo/make-demo-audio.py), isolated browser context, fixed 1280x720 viewport,
// waits for visible application state. A visible cursor dot is injected into the recorded page only (not part of the product).
// Usage: node server.mjs ; node docs/demo/capture.mjs      -> out/demo/s2.webm, s2-events.json, app-still.png
import { chromium } from 'playwright-core';
import { writeFileSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { plan, OUT } from './plan.mjs';

const BASE = process.env.BASE_URL || 'http://localhost:8731';
const FILE = `${OUT}/rehearsal-take3.mp3`;
const P = plan();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

mkdirSync(`${OUT}/video`, { recursive: true });
for (const f of readdirSync(`${OUT}/video`)) rmSync(`${OUT}/video/${f}`);
const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, colorScheme: 'dark', recordVideo: { dir: `${OUT}/video`, size: { width: 1280, height: 720 } } });
const tCreate = Date.now();
const page = await context.newPage();
await page.goto(BASE + '/');
await page.addStyleTag({ content: '#__cur{position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(243,181,91,.85);border:2px solid #fff;z-index:9999;pointer-events:none;transition:transform .08s}#__cur.down{transform:scale(.7);background:rgba(95,214,189,.95)}' });
await page.evaluate(() => {
  const c = document.createElement('div'); c.id = '__cur'; document.body.append(c);
  addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
  addEventListener('mousedown', () => c.classList.add('down'), true); addEventListener('mouseup', () => c.classList.remove('down'), true);
  window.__samples = []; window.__t0 = performance.now();
  setInterval(() => { const p = window.mp3playback.player; window.__samples.push([Math.round(performance.now() - window.__t0), p.state, p.position]); }, 20);
});
await page.mouse.move(900, 500);
const tMark = Date.now(); // video time 0 for the scene = this instant (video started at page creation)
const at = (sec) => sleep(Math.max(0, tMark + sec * 1000 - Date.now()));
const a = P.s2_actions;

// open the demo file through the real Choose button (file dialog itself is not recorded by the browser)
const btn = page.locator('#open-btn');
await at(a.choose - 1.1);
const bb = await btn.boundingBox();
await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 22 });
await at(a.choose);
const [fc] = await Promise.all([page.waitForEvent('filechooser'), btn.click()]);
await fc.setFiles(FILE);
await page.waitForFunction(() => window.mp3playback.player.state === 'playing' && window.mp3playback.player.position > 0.3);
await page.waitForFunction(() => window.mp3playback.player.overview && window.mp3playback.player.overview.fraction >= 1, null, { timeout: 20000 });

const moveClick = async (sel, sec, frac) => {
  const box = await page.locator(sel).boundingBox();
  const x = box.x + box.width * (frac ?? 0.5), y = box.y + box.height * 0.5;
  await page.mouse.move(x, y, { steps: 22 });
  await at(sec);
  await page.mouse.click(x, y);
};
await at(a.pause - 1.0);
const pbox = await page.locator('#play').boundingBox();
await page.mouse.move(pbox.x + pbox.width / 2, pbox.y + pbox.height / 2, { steps: 24 });
await at(a.pause); await page.click('#play');                       // pause
await at(a.play - 0.1); await page.click('#play');                  // resume
const sbox = await page.locator('#seek').boundingBox();
await page.mouse.move(sbox.x + sbox.width * 0.3, sbox.y + 40, { steps: 10 });
await at(a.seek - 0.6);
await page.mouse.move(sbox.x + 1 + (sbox.width - 2) * 0.385, sbox.y + 40, { steps: 18 });
await at(a.seek);
await page.mouse.click(sbox.x + 1 + (sbox.width - 2) * 0.385, sbox.y + 40);   // seek to the chorus (~38 s of 100 s)
await at(P.s2_len - 0.9);
await page.screenshot({ path: `${OUT}/app-still.png`, clip: { x: 200, y: 10, width: 880, height: 503 } });
await at(P.s2_len);
const samples = await page.evaluate(() => window.__samples);
const info = await page.evaluate(() => { const s = window.mp3playback.player.snapshot(); return { fileName: s.fileName, duration: s.duration, state: s.state, position: s.position }; });
const tEnd = Date.now();
await context.close(); await browser.close();
const vids = readdirSync(`${OUT}/video`).filter((f) => f.endsWith('.webm'));
renameSync(`${OUT}/video/${vids[0]}`, `${OUT}/s2.webm`);
writeFileSync(`${OUT}/s2-events.json`, JSON.stringify({ videoOffsetSeconds: (tMark - tCreate) / 1000, sceneSeconds: (tEnd - tMark) / 1000, info, samples }, null, 0));
console.log('captured scene 2:', JSON.stringify({ offset: (tMark - tCreate) / 1000, seconds: (tEnd - tMark) / 1000, info }));
