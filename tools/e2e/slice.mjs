// First-slice smoke test: open a real MP3 in Chrome, confirm our decoder's PCM reaches the audio output graph.
import { launch, snap, sleep, waitFor, openFile } from './harness.mjs';

const file = process.argv[2] || 'testdata/generated/stereo_44k_cbr128_joint.mp3';
const { browser, page, logs } = await launch();
await page.evaluate(() => window.mp3playback.player); // handle exists
await openFile(page, file);
await waitFor(page, (s) => s.state === 'playing' && s.position > 0.5, 'playing past 0.5 s');
await page.evaluate(() => window.mp3playback.player.captureStart());
await sleep(1500);
const s = await snap(page);
const stats = await page.evaluate(async () => {
  const c = await window.mp3playback.player.captureStop();
  let e = 0, pk = 0; for (let i = 0; i < c.l.length; i++) { e += c.l[i] * c.l[i]; pk = Math.max(pk, Math.abs(c.l[i])); }
  return { frames: c.l.length, rms: Math.sqrt(e / c.l.length), peak: pk, sampleRate: c.sampleRate };
});
console.log(JSON.stringify({ s, stats, logs: logs.slice(-5) }, null, 1));
await page.screenshot({ path: 'out/slice.png' });
await browser.close();
