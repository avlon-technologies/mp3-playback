// Captures the clean desktop and mobile screens in design/screens/ (light and dark themes) from the running app.
// Reproduce: node server.mjs --test-hooks ; node tools/e2e/design-shots.mjs
import { launch, snap, sleep, waitFor } from './harness.mjs';
import { mkdirSync } from 'node:fs';

mkdirSync('design/screens', { recursive: true });
const FILE = 'testdata/real/amethyst_to_be_free.mp3';
const sets = [
  { tag: 'desktop-light', width: 1100, height: 760, colorScheme: 'light', mobile: false },
  { tag: 'desktop-dark', width: 1100, height: 760, colorScheme: 'dark', mobile: false },
  { tag: 'mobile-light', width: 390, height: 844, colorScheme: 'light', mobile: true },
  { tag: 'mobile-dark', width: 390, height: 844, colorScheme: 'dark', mobile: true },
];
for (const set of sets) {
  const { browser, page } = await launch(set);
  const p = (name) => page.screenshot({ path: `design/screens/${set.tag}-${name}.png` });
  await p('1-empty');
  await page.setInputFiles('#file-input', FILE);
  await waitFor(page, (s) => s.state === 'playing' && s.position > 0.5, 'playing');
  await page.waitForFunction(() => window.mp3playback.player.overview && window.mp3playback.player.overview.fraction >= 1, null, { timeout: 30000 });
  await page.evaluate(() => window.mp3playback.player.seek(37));
  await sleep(1200);
  await p('2-playing');
  await page.click('#play'); await sleep(300);
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); // visible keyboard focus
  await p('3-paused-focus');
  await page.setInputFiles('#file-input', 'testdata/bad/not-audio.mp3');
  await page.waitForSelector('#error:not([hidden])'); await sleep(300);
  await p('4-error');
  await browser.close();
}
console.log('screens written to design/screens/');
