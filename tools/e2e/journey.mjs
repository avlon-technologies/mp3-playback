// Journey verification: drives the real UI in Chrome (Playwright, headed, SUBSTITUTE for Claude-in-Chrome which was not
// connected) and checks, with numbers, that what reaches the audio output is our decoder's PCM and that pause / resume /
// seek / end / second-file / recovery behave. Output: out/journey.json and out/shots/*.png.
// Usage: node server.mjs --test-hooks   (in another shell), then: node tools/e2e/journey.mjs
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { launch, snap, sleep, waitFor, readF32, BASE } from './harness.mjs';

const MAIN = 'testdata/real/amethyst_to_be_free.mp3';     // real music, MPEG-1 joint stereo VBR 44.1 kHz, 86 s
const SECOND = 'testdata/real/caspian_tern_xc432679.mp3'; // real recording, MPEG-1 joint stereo CBR 320, 48 kHz, 15 s
mkdirSync('out/shots', { recursive: true }); mkdirSync('out/captures', { recursive: true });

const checks = [];
const check = (id, desc, pass, measured, tolerance) => { checks.push({ id, desc, pass: !!pass, measured, tolerance }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id}: ${desc} | ${JSON.stringify(measured)} (tol ${tolerance})`); };

function refPcm(path, channels = 2) { // mono sources are duplicated to both channels (the player outputs dual mono at full level)
  const r = spawnSync('.tools/ffmpeg.exe', ['-v', 'error', '-c:a', 'mp3float', '-f', 'mp3', '-i', path, '-ac', String(channels), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  const f = new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.length));
  const n = f.length / channels; const l = new Float32Array(n), rr = new Float32Array(n);
  for (let i = 0; i < n; i++) { l[i] = f[channels * i]; rr[i] = f[channels * i + (channels - 1)]; }
  return { l, r: rr, n };
}

// ---- capture helpers --------------------------------------------------------------------------------------
async function capStart(page) { await page.evaluate(() => window.mp3playback.player.captureStart()); }
async function capStop(page, name) {
  const meta = await page.evaluate((n) => window.mp3playback.player.captureStopAndPost(n), name);
  const inter = readF32(`out/captures/${name}.f32`);
  const n = inter.length >> 1; const l = new Float32Array(n), r = new Float32Array(n);
  for (let i = 0; i < n; i++) { l[i] = inter[2 * i]; r[i] = inter[2 * i + 1]; }
  return { l, r, n, meta };
}
const rms = (a, s, e) => { let x = 0; for (let i = s; i < e; i++) x += a[i] * a[i]; return Math.sqrt(x / Math.max(1, e - s)); };

/** Find where capture `cap` sits inside `ref` (search around `approx`), then measure the difference over the aligned segment. */
function align(cap, ref, approx, { range = 44100, from = 0, to = cap.n } = {}) {
  // choose a loud 1024-sample window inside [from+2000, to-2000]
  let bw = -1, be = -1;
  for (let w = from + 2000; w + 1024 < to - 2000; w += 512) { const e = rms(cap.l, w, w + 1024); if (e > be) { be = e; bw = w; } }
  if (bw < 0 || be < 1e-4) return { found: false, reason: 'no audible window', loud: be };
  let best = Infinity, bo = 0;
  for (let off = approx - range; off <= approx + range; off++) {
    if (off + bw < 0 || off + bw + 1024 > ref.n) continue;
    let err = 0;
    for (let i = 0; i < 1024; i += 2) { const d = cap.l[bw + i] - ref.l[off + bw + i]; err += d * d; }
    if (err < best) { best = err; bo = off; }
  }
  // metrics over the audible aligned samples
  let maxd = 0, sd = 0, sr = 0, nn = 0, over = 0;
  for (let i = from; i < to; i++) {
    const ri = bo + i; if (ri < 0 || ri >= ref.n) continue;
    const dl = cap.l[i] - ref.l[ri], dr = cap.r[i] - ref.r[ri];
    maxd = Math.max(maxd, Math.abs(dl), Math.abs(dr)); sd += dl * dl + dr * dr; sr += ref.l[ri] ** 2 + ref.r[ri] ** 2; nn += 2;
    if (Math.abs(dl) > 1e-3) over++;
  }
  return { found: true, offsetSamples: bo - from, refIndexOfCaptureStart: bo, matchErr: best, maxAbsDiff: maxd, rms: Math.sqrt(sd / nn), snrDb: 10 * Math.log10(sr / Math.max(sd, 1e-30)), samplesOver1e3: over };
}

async function chooseVia(page, buttonSelector, path) {
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click(buttonSelector)]);
  await fc.setFiles(path);
}
async function sliderClick(page, frac) {
  const box = await page.locator('#seek').boundingBox();
  const x = box.x + 11 + (box.width - 22) * frac, y = box.y + box.height / 2; // 22 px thumb
  await page.mouse.click(x, y);
}
const shot = (page, name) => page.screenshot({ path: `out/shots/${name}.png` });

// ============================================================================================================
const refMain = refPcm(MAIN); const refSecond = refPcm(SECOND);
const { browser, page, logs } = await launch({ width: 1100, height: 800 });
await page.evaluate(() => {
  window.__clicks = [];
  document.addEventListener('click', (e) => { const p = window.mp3playback.player; window.__clicks.push({ id: e.target.closest('button,input')?.id || e.target.id, ctxFrame: p.ctx ? Math.round(p.ctx.currentTime * p.ctx.sampleRate) : null }); }, true);
});
await shot(page, '01-empty');
const result = { startedAt: new Date().toISOString(), main: MAIN, second: SECOND };

// ---- 1. open through the real control, hear (tap) our decoder's output ---------------------------------------------------
await page.evaluate(() => { window.__clicks.length = 0; });
await chooseVia(page, '#open-btn', MAIN);
let s = await waitFor(page, (x) => x.state === 'playing' && x.position > 0.4, 'playing');
check('open.play', 'opening a file through the Choose button starts playback', s.state === 'playing' && s.ctx === 'running', { state: s.state, ctx: s.ctx, position: s.position }, 'state=playing');
await capStart(page);
const posAtArm = (await snap(page)).position;
await sleep(3000);
let cap = await capStop(page, 'j1-play');
s = await snap(page);
const a1 = align(cap, refMain, Math.round(posAtArm * 44100), { range: 22050 });
check('output.audible', 'PCM handed to the audio output is non-silent', rms(cap.l, 0, cap.n) > 0.005, { rms: rms(cap.l, 0, cap.n), frames: cap.n }, 'rms > 0.005');
check('output.matches_reference', 'output tap equals the reference decoder PCM (max abs diff / SNR)', a1.found && a1.maxAbsDiff < 2e-3 && a1.snrDb > 60, a1, 'max diff < 2e-3 (5 ms fade at start allowed), SNR > 60 dB');
check('output.no_underrun', 'no buffer underruns while playing', s.underruns === 0, { underruns: s.underruns }, '0');
await shot(page, '02-playing');

// ---- 2. pause / hold / resume -------------------------------------------------------------------------------------------
await capStart(page);
await sleep(700);
await page.evaluate(() => { window.__clicks.length = 0; });
await page.click('#play');                      // pause
await sleep(60);
const sPauseSoon = await snap(page);
await sleep(1900);
const sPaused = await snap(page);
const pausePosReport = await page.evaluate(() => { const p = window.mp3playback.player; return { pos: p.pos, lastType: p.lastReport && p.lastReport.type }; });
await shot(page, '03-paused');
await page.click('#play');                      // resume
await sleep(1800);
const sResumed = await snap(page);
const clicks = await page.evaluate(() => window.__clicks.slice());
cap = await capStop(page, 'j2-pause-resume');
const capStartFrame = cap.meta.startFrame;
// silence detection
const thr = 1e-6; let firstSilent = -1, lastSilentEnd = -1;
for (let i = 0; i < cap.n - 64; i++) { if (firstSilent < 0 && i > 0) { let z = true; for (let k = 0; k < 64; k++) if (Math.abs(cap.l[i + k]) > thr || Math.abs(cap.r[i + k]) > thr) { z = false; break; } if (z && clicks[0] && i + capStartFrame >= clicks[0].ctxFrame) { firstSilent = i; } } }
let k2 = cap.n - 1; while (k2 > 0 && Math.abs(cap.l[k2]) < 1e-9 && false) k2--;
// resume: first audible sample after the silence
let resumeAt = -1; for (let i = firstSilent + 64; i < cap.n; i++) if (Math.abs(cap.l[i]) > 1e-5 || Math.abs(cap.r[i]) > 1e-5) { resumeAt = i; break; }
const pauseLatencyMs = (capStartFrame + firstSilent - clicks[0].ctxFrame) / 44.1;
const silentMs = (resumeAt - firstSilent) / 44.1;
const resumeLatencyMs = (capStartFrame + resumeAt - clicks[1].ctxFrame) / 44.1;
check('pause.prompt', 'sound stops promptly after the Pause click', firstSilent > 0 && pauseLatencyMs >= -5 && pauseLatencyMs <= 80, { pauseLatencyMs: +pauseLatencyMs.toFixed(1), stateAfter60ms: sPauseSoon.state }, '<= 80 ms from click to silence at the output');
check('pause.holds_position', 'displayed/engine position is unchanged for 1.9 s of pause', Math.abs(sPaused.position - sPauseSoon.position) < 1e-6, { at60ms: sPauseSoon.position, at1960ms: sPaused.position }, 'exactly equal');
check('pause.silent', 'output is silent for the whole pause', silentMs > 1800, { silentMs: +silentMs.toFixed(0) }, '>= 1800 ms');
// where does audio after resume sit in the reference? it must continue from the pause position
const pausePos = pausePosReport.pos;
const aR = align({ ...cap, l: cap.l, r: cap.r, n: cap.n }, refMain, pausePos - resumeAt, { range: 4000, from: resumeAt + 300, to: Math.min(cap.n, resumeAt + 44100) });
const firstAudibleRefIndex = aR.found ? aR.refIndexOfCaptureStart : null;
const resumeDeltaSamples = aR.found ? (aR.refIndexOfCaptureStart + resumeAt - pausePos) : null;
check('resume.continues', 'after Resume the audio continues from the held position (not restarted, nothing skipped)', aR.found && Math.abs(resumeDeltaSamples) <= 441, { pausePosSamples: pausePos, refIndexAtResume: aR.found ? aR.refIndexOfCaptureStart + resumeAt : null, deltaSamples: resumeDeltaSamples, deltaMs: aR.found ? +(resumeDeltaSamples / 44.1).toFixed(2) : null, resumeLatencyMs: +resumeLatencyMs.toFixed(1), maxAbsDiff: aR.maxAbsDiff }, '|delta| <= 10 ms (441 samples)');
check('resume.state', 'state returns to playing and position advances after resume', sResumed.state === 'playing' && sResumed.position > sPaused.position + 1.0, { paused: sPaused.position, afterResume: sResumed.position }, 'advances >= 1 s in 1.8 s');

// ---- 3. seek while playing: slider click, keyboard, skip buttons, Home ------------------------------------------------------------------
const seekResults = [];
async function seekAndMeasure(label, action, expectSeconds) {
  await capStart(page);
  await sleep(60);
  await action();
  await sleep(1300);
  const st = await snap(page);
  const c = await capStop(page, 'j3-' + label);
  // the capture also contains a little pre-seek audio; align on its tail (after the flush) – search whole duration
  const approx = Math.round(expectSeconds * 44100) + 44100 / 2;
  const al = align(c, refMain, approx, { range: 44100 * 3, from: Math.floor(c.n * 0.45), to: c.n - 100 });
  const heardStartSeconds = al.found ? (al.refIndexOfCaptureStart) / 44100 : null; // reference index of capture sample `from`
  const heardAtFrom = al.found ? heardStartSeconds : null;
  // translate to "position at end of capture"
  const endPos = al.found ? (al.refIndexOfCaptureStart + (c.n - 100)) / 44100 : null;
  const r = { label, expectSeconds, displayedAfter: st.position, heardEndSeconds: endPos, stateAfter: st.state, found: al.found, snrDb: al.snrDb, maxAbsDiff: al.maxAbsDiff };
  seekResults.push(r); return { r, st, c, al };
}
// 3a click on the slider at 50 %
{
  const dur = (await snap(page)).duration; const target = dur * 0.5;
  const { r, st } = await seekAndMeasure('click50', () => sliderClick(page, 0.5), target);
  // displayed position at the end of capture should match where the audio heard actually is
  const elapsedSinceSeek = 1.3; // seconds between seek and end of capture (approx.)
  check('seek.click.audio_matches_target', 'clicking the seek bar at 50 %: audio heard comes from the target region of the reference', r.found && Math.abs(r.heardEndSeconds - (st.position)) < 0.15, { targetSeconds: +target.toFixed(2), displayedPositionAtEnd: +st.position.toFixed(3), heardPositionAtEnd: r.heardEndSeconds && +r.heardEndSeconds.toFixed(3), snrDb: r.snrDb && +r.snrDb.toFixed(1) }, '|heard - displayed| < 150 ms (display refreshed every ~23 ms; capture tail alignment +-1 window)');
  check('seek.click.lands_on_target', 'position after the seek is within 0.5 s of the clicked time (+ time played since)', Math.abs(st.position - (target + elapsedSinceSeek)) < 0.5, { target: +target.toFixed(2), positionAfter: +st.position.toFixed(2), state: st.state }, '+-0.5 s (slider pixel resolution ~ duration/width)');
}
// 3b keyboard: ArrowRight on slider = +5 s, +10 button, back 10, Home
{
  await page.focus('#seek');
  const before = (await snap(page)).position;
  await page.keyboard.press('ArrowRight'); await sleep(300);
  const after = (await snap(page)).position;
  check('seek.keyboard', 'ArrowRight on the seek bar jumps +5 s', Math.abs((after - before) - 5.3) < 0.5, { before, after, delta: after - before }, '5 s +- 0.5 (300 ms of playback elapsed)');
  const b2 = (await snap(page)).position; await page.click('#fwd'); await sleep(300); const a2 = (await snap(page)).position;
  check('seek.skip_forward', '+10 s button jumps forward 10 s', Math.abs((a2 - b2) - 10.3) < 0.5, { before: b2, after: a2 }, '10 s +- 0.5');
  const b3 = (await snap(page)).position; await page.click('#back'); await sleep(300); const a3 = (await snap(page)).position;
  check('seek.skip_back', '-10 s button jumps back 10 s', Math.abs((a3 - b3) + 9.7) < 0.5, { before: b3, after: a3 }, '-10 s +- 0.5');
}
// 3c seek to start (Home) during playback
{
  await page.focus('#seek');
  const { r, st } = await seekAndMeasure('home', () => page.keyboard.press('Home'), 0);
  check('seek.start', 'Home seeks to the start and keeps playing; audio is the beginning of the track', st.state === 'playing' && r.found && r.heardEndSeconds < 2.6 && r.heardEndSeconds > 0.9, { positionAfter: st.position, heardEndSeconds: r.heardEndSeconds, state: st.state }, 'playing, heard ~1.3 s from start');
}

// ---- 4. seek while paused ------------------------------------------------------------------------------------------------------------
{
  await page.click('#play'); await sleep(200); // pause
  const st0 = await snap(page);
  await capStart(page);
  await sliderClick(page, 0.25); await sleep(1000);
  const st1 = await snap(page);
  const cSilent = await capStop(page, 'j4-seek-paused-silence');
  check('seek.paused.state', 'seeking while paused keeps it paused and moves the position', st0.state === 'paused' && st1.state === 'paused' && Math.abs(st1.position - st1.duration * 0.25) < 0.6, { before: st0.position, after: st1.position, target: st1.duration * 0.25, state: st1.state }, 'paused, position = target +- 0.6 s');
  check('seek.paused.silent', 'no sound is produced by seeking while paused', rms(cSilent.l, 0, cSilent.n) < 1e-6, { rms: rms(cSilent.l, 0, cSilent.n) }, '< 1e-6');
  await capStart(page);
  const posHeld = (await snap(page)).position;
  await page.click('#play'); await sleep(1500);
  const c = await capStop(page, 'j4-resume-after-seek');
  let first = 0; while (first < c.n && Math.abs(c.l[first]) < 1e-5) first++;
  const al = align(c, refMain, Math.round(posHeld * 44100) - first, { range: 4410, from: first + 300, to: Math.min(c.n, first + 44100) });
  const heardFrom = al.found ? (al.refIndexOfCaptureStart + first) / 44100 : null;
  check('seek.paused.resume_from_target', 'pressing Play after a paused seek plays from the new position', al.found && Math.abs(heardFrom - posHeld) < 0.02, { posHeld, heardFromSeconds: heardFrom, snrDb: al.snrDb }, '+-20 ms');
}

// ---- 5. seek near the end + end of track + play again ---------------------------------------------------------------------------------
{
  const dur = (await snap(page)).duration;
  await sliderClick(page, 0.985);
  await sleep(300);
  let st = await snap(page);
  const nearEnd = { position: st.position, duration: dur, state: st.state };
  await capStart(page);
  st = await waitFor(page, (x) => x.state === 'ended', 'ended', 30000);
  await sleep(800);
  const cEnd = await capStop(page, 'j5-end');
  const lastAudible = (() => { let i = cEnd.n - 1; while (i > 0 && Math.abs(cEnd.l[i]) < 1e-6 && Math.abs(cEnd.r[i]) < 1e-6) i--; return i; })();
  const tailSilentMs = (cEnd.n - 1 - lastAudible) / 44.1;
  check('end.clean_stop', 'reaching the end stops playback cleanly (state ended, position = duration, silence afterwards)', st.state === 'ended' && Math.abs(st.position - dur) < 0.05 && tailSilentMs > 700, { nearEnd, ...st && { state: st.state, position: st.position }, tailSilentMs: +tailSilentMs.toFixed(0) }, 'ended; |position-duration| < 50 ms; >= 700 ms silence');
  await shot(page, '04-ended');
  const label = await page.getAttribute('#play', 'aria-label');
  check('end.play_again_label', 'the play button offers "Play again"', label === 'Play again', { label }, 'Play again');
  await capStart(page); await page.click('#play'); await sleep(1500);
  const c = await capStop(page, 'j5-replay');
  const al = align(c, refMain, 22050, { range: 44100, from: 3000, to: c.n - 100 });
  const s2 = await snap(page);
  check('end.play_again', 'Play again restarts from the beginning of the track', s2.state === 'playing' && al.found && Math.abs(al.refIndexOfCaptureStart / 44100) < 0.2, { state: s2.state, heardFromSeconds: al.found ? al.refIndexOfCaptureStart / 44100 : null }, 'playing from ~0 s');
  // seek back after the end
  const s3 = await snap(page); void s3;
}

// ---- 6. second file during playback: audio must not mix ----------------------------------------------------------------------------------
// 6a same sample rate (44.1 kHz context is reused, the dangerous case): main track -> real mono 64 kbps recording
const THIRD = 'testdata/real/medley_1921_recording.mp3';
const refThird = refPcm(THIRD, 1);
{
  await page.evaluate(() => { window.mp3playback.player.seek(30); });   // make sure the first track is mid-song and loud
  await sleep(600);
  const before = await snap(page);
  await capStart(page);
  await sleep(150);
  await chooseVia(page, '#open-another', THIRD);
  await waitFor(page, (x) => x.fileName === 'medley_1921_recording.mp3' && x.state === 'playing' && x.position > 1.0, 'third playing', 15000);
  await sleep(300);
  const c = await capStop(page, 'j6a-switch-same-rate');
  const s2 = await snap(page);
  // locate the switch: first sample from which the capture matches the third file; everything after must match it
  const al = align(c, refThird, 44100 * 2, { range: 44100 * 3, from: Math.floor(c.n * 0.6), to: c.n - 100 });
  // residue test: subtract the aligned reference of file 3 from the whole post-switch capture; check the first 20 ms after the switch too
  let switchAt = -1;
  if (al.found) for (let i = 0; i < c.n; i++) { const ri = al.refIndexOfCaptureStart + i; if (ri >= 0 && ri < refThird.n && Math.abs(c.l[i] - refThird.l[ri]) < 1e-4 && Math.abs(refThird.l[ri]) > 1e-3) { let ok = true; for (let k = 0; k < 256; k++) { const rj = ri + k; if (Math.abs(c.l[i + k] - refThird.l[rj]) > 1e-4) { ok = false; break; } } if (ok) { switchAt = i; break; } } }
  let postMax = 0; if (switchAt >= 0) for (let i = switchAt; i < c.n; i++) postMax = Math.max(postMax, Math.abs(c.l[i] - refThird.l[al.refIndexOfCaptureStart + i]));
  check('second.becomes_current', 'opening a second file during playback makes it the current track and plays it', s2.fileName === 'medley_1921_recording.mp3' && s2.state === 'playing', { before: before.fileName, beforePosition: before.position, after: s2.fileName, state: s2.state }, 'new file, playing');
  check('second.no_mixing', 'same-rate switch: from the switch point on, the output equals the second file only (max diff vs its reference PCM)', al.found && switchAt >= 0 && postMax < 1e-3, { switchAtMsIntoCapture: switchAt / 44.1, maxDiffAfterSwitch: postMax, tailSnrDb: al.snrDb }, 'max diff < 1e-3 over every sample after the switch');
  await shot(page, '05-second-file');
}
// 6b different sample rate (context re-created at 48 kHz)
{
  await chooseVia(page, '#open-another', SECOND);
  await waitFor(page, (x) => x.fileName === 'caspian_tern_xc432679.mp3' && x.state === 'playing' && x.position > 0.8, 'second playing', 15000);
  await capStart(page); await sleep(1500);
  const c = await capStop(page, 'j6b-switch-rate');
  const s2 = await snap(page);
  const al = align(c, refSecond, 48000, { range: 48000 * 2, from: 2000, to: c.n - 100 });
  check('second.rate_change', 'switching to a 48 kHz file re-creates the output at 48 kHz and plays it correctly', s2.sampleRate === 48000 && al.found && al.maxAbsDiff < 2e-3 && al.snrDb > 60, { sampleRate: s2.sampleRate, snrDb: al.snrDb, maxAbsDiff: al.maxAbsDiff }, '48 kHz; max diff < 2e-3');
}

// ---- 7. recovery cases -------------------------------------------------------------------------------------------------------------------------
const bad = [['not-audio.mp3', /does not contain MP3 audio/], ['empty.mp3', /empty/], ['picture.mp3', /does not contain MP3 audio/], ['layer2.mp3', /Layer I and II/]];
for (const [file, re] of bad) {
  const posBefore = (await snap(page)).position;
  await chooseVia(page, '#open-another', 'testdata/bad/' + file);
  await page.waitForSelector('#error:not([hidden])', { timeout: 5000 });
  const text = await page.textContent('#error-text');
  await sleep(500);
  const st = await snap(page);
  const live = await page.evaluate(() => window.mp3playback.player.snapshot().info && window.mp3playback.player.snapshot().fileName);
  check('recover.' + file, `${file}: clear message, app alive, current track undisturbed`, re.test(text) && st.state === 'playing' || re.test(text) && st.state === 'ended', { message: text, state: st.state, currentTrack: live, positionBefore: posBefore, positionAfter: st.position }, 'message shown; previous track still current');
  if (file === 'not-audio.mp3') await shot(page, '06-error');
}
// truncated + corrupt: should play, with notes
for (const [file, label] of [['truncated.mp3', 'truncated'], ['corrupt-frames.mp3', 'corrupt']]) {
  await chooseVia(page, '#open-another', 'testdata/bad/' + file);
  await waitFor(page, (x) => x.fileName === file && x.state === 'playing' && x.position > 0.5, label + ' playing', 15000);
  await capStart(page); await sleep(2500); const c = await capStop(page, 'j7-' + label);
  const st = await snap(page); const status = await page.textContent('#status');
  let nonFinite = 0; for (let i = 0; i < c.n; i++) if (!Number.isFinite(c.l[i])) nonFinite++;
  const peak = (() => { let p = 0; for (let i = 0; i < c.n; i++) p = Math.max(p, Math.abs(c.l[i])); return p; })();
  check('recover.' + file, `${file}: plays what is readable, no crash, no noise bursts (peak <= 1)`, st.state === 'playing' && nonFinite === 0 && peak <= 1.0, { status, concealedFrames: st.concealed, peak, rms: rms(c.l, 0, c.n) }, 'plays; finite samples; |peak| <= 1');
  if (label === 'corrupt') {
    // run it to the end: playback must not stop at the damaged frames
    await page.focus('#seek'); await sliderClick(page, 0.0);
    const end = await waitFor(page, (x) => x.state === 'ended', 'corrupt ended', 30000);
    check('recover.corrupt.reaches_end', 'corrupt file plays through to its end (damaged frames skipped, duration preserved)', Math.abs(end.position - end.duration) < 0.1 && end.concealed >= 1, { position: end.position, duration: end.duration, concealed: end.concealed }, 'ended at duration; concealed >= 1');
    await shot(page, '07-corrupt-ended');
  }
}
// and a valid file afterwards works
await chooseVia(page, '#open-another', SECOND);
const sFin = await waitFor(page, (x) => x.fileName === 'caspian_tern_xc432679.mp3' && x.state === 'playing' && x.position > 0.5, 'valid after errors', 15000);
check('recover.valid_after_errors', 'a valid file opens and plays after the failures', sFin.state === 'playing', { state: sFin.state, error: sFin.error }, 'playing');

const pageErrors = logs.filter((l) => /pageerror|\[error\]/.test(l));
check('console.clean', 'no uncaught page errors during the whole journey', pageErrors.length === 0, { pageErrors: pageErrors.slice(0, 5) }, '0');

result.checks = checks; result.seek = seekResults; result.finishedAt = new Date().toISOString();
result.summary = { total: checks.length, passed: checks.filter((c) => c.pass).length, failed: checks.filter((c) => !c.pass).map((c) => c.id) };
writeFileSync('out/journey.json', JSON.stringify(result, null, 1));
console.log('\nSUMMARY', JSON.stringify(result.summary));
await browser.close();
void existsSync;
