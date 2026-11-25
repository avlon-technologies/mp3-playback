// Shared helpers for browser verification (Playwright driving the system Chrome, headed so the real audio device is used).
// SUBSTITUTE NOTE: the Claude-in-Chrome extension was not connected in this run, so Playwright stands in for it.
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';

export const BASE = process.env.BASE_URL || 'http://localhost:8731';

export async function launch({ width = 1100, height = 800, headless = false, colorScheme = 'light', mobile = false } = {}) {
  const browser = await chromium.launch({
    channel: 'chrome', headless,
    args: ['--autoplay-policy=no-user-gesture-required', '--disable-features=AudioServiceOutOfProcess,MediaSessionService'].slice(0, 1),
  });
  const context = await browser.newContext({ viewport: { width, height }, acceptDownloads: false, colorScheme, ...(mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  await page.goto(BASE + '/');
  return { browser, context, page, logs };
}

export const snap = (page) => page.evaluate(() => {
  const p = window.mp3playback.player; const s = p.snapshot();
  return { state: s.state, position: s.position, duration: s.duration, concealed: s.concealed, underruns: s.underruns, error: s.error, fileName: s.fileName, ctx: p.ctx && p.ctx.state, epoch: p.epoch, buffered: p.bufferedEnd - p.pos, sampleRate: p.sampleRate };
});

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function waitFor(page, pred, desc, timeout = 8000) {
  const t0 = Date.now();
  for (;;) {
    const s = await snap(page);
    if (pred(s)) return s;
    if (Date.now() - t0 > timeout) throw new Error('timeout waiting for ' + desc + ' state=' + JSON.stringify(s));
    await sleep(40);
  }
}

export async function openFile(page, path) {
  await page.setInputFiles('#file-input', path);
}

export function readF32(path) { const b = readFileSync(path); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); }
