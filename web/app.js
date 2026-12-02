import { Player } from '/player.js';
import { EQ_BANDS, EQ_PRESETS, EQ_MAX_DB } from '/equalizer.js';
import { BAND_COUNT, BAND_LO, BAND_HI, bandEdges, bandLevels } from '/spectrum.js';

const $ = (id) => document.getElementById(id);
const player = new Player();
window.mp3playback = { player }; // handle for the verification harness

const els = {
  empty: $('empty'), player: $('player'), error: $('error'), fileInput: $('file-input'), title: $('title'), artist: $('artist'),
  format: $('format'), seek: $('seek'), cur: $('time-current'), tot: $('time-total'), play: $('play'), status: $('status'),
  viz: $('viz'), frames: $('frame-readout'), eqPreset: $('eq-preset'), eqBands: $('eq-bands'), volume: $('volume'), volumeVal: $('volume-val'), eqCard: $('eq-card'), eqToggle: $('eq-toggle'),
  anCard: $('an-card'), anToggle: $('an-toggle'), anViz: $('an-viz'),
};

const fmtTime = (s) => {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};

function specItems(info) {
  const khz = (info.sampleRate / 1000).toString().replace(/\.0$/, '');
  return [
    ['Format', `${info.version} Layer III`],
    ['Sample rate', `${khz} kHz`],
    ['Channels', info.modeName],
    ['Bitrate', info.vbr ? `VBR ${info.minBitrate}\u2013${info.maxBitrate} kbps` : `CBR ${info.bitrateKbps} kbps`],
  ];
}

const ERROR_HINTS = {
  'not-mp3': 'Choose a file that ends in .mp3 and contains MPEG audio.',
  unsupported: 'Only MP3 (MPEG Layer III) is supported.',
  corrupt: 'The file may be damaged or incomplete.',
};

let dragging = false;
let dragTime = 0;
let waveformDirty = true;
let lastTrackKey = '';

function render(s) {
  const hasTrack = !!s.info;
  els.empty.hidden = hasTrack;
  els.player.hidden = !hasTrack;
  els.eqCard.hidden = !hasTrack || els.eqToggle.getAttribute('aria-expanded') !== 'true';
  els.anCard.hidden = !hasTrack || els.anToggle.getAttribute('aria-expanded') !== 'true';
  if (s.error) {
    $('error').hidden = false;
    $('error-title').textContent = hasTrack ? 'That file can\'t be played, so the current track keeps going' : 'That file can\'t be played';
    $('error-text').textContent = `${s.error.fileName}: ${s.error.message}`;
    $('error-hint').textContent = ERROR_HINTS[s.error.code] || '';
  } else {
    $('error').hidden = true;
  }
  if (!hasTrack) return;
  const key = s.fileName + '|' + s.info.totalSamples;
  if (key !== lastTrackKey) {
    lastTrackKey = key;
    els.title.textContent = s.info.id3.title || s.fileName.replace(/\.mp3$/i, '');
    els.artist.textContent = s.info.id3.artist || (s.info.id3.title ? s.fileName : '');
    els.format.replaceChildren(...specItems(s.info).map(([k, v]) => { const d = document.createElement('div'); const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; d.append(dt, dd); return d; }));
    els.seek.max = String(Math.round(s.info.duration * 10));
    waveformDirty = true;
    els.tot.textContent = fmtTime(s.info.duration);
    document.title = `${els.title.textContent} - mp3-playback`;
  }
  if (!dragging) {
    const t = s.position;
    els.seek.value = String(Math.round(t * 10));
    els.cur.textContent = fmtTime(t);
    els.seek.setAttribute('aria-valuetext', `${fmtTime(t)} of ${fmtTime(s.info.duration)}`);
  }
  els.play.dataset.state = s.state === 'playing' ? 'playing' : 'paused';
  els.play.setAttribute('aria-label', s.state === 'playing' ? 'Pause' : s.state === 'ended' ? 'Play again' : 'Play');
  const damaged = (s.concealed ? ` (${s.concealed} damaged frame${s.concealed > 1 ? 's' : ''} skipped)` : '') + (s.info.truncated ? ' This file is cut off: it ends earlier than its header says.' : '');
  const text = {
    loading: 'Loading…', ready: 'Ready', playing: 'Playing', paused: `Paused at ${fmtTime(s.position)}`, ended: 'Finished. Press play to hear it again.',
  }[s.state] || '';
  els.status.textContent = text + damaged;
  if (typeof s.volume === 'number') {
    const pct = Math.round(s.volume * 100);
    els.volume.value = String(pct); els.volumeVal.textContent = pct + '%'; els.volume.setAttribute('aria-valuetext', pct + ' percent');
    els.volume.style.setProperty('--fill', pct + '%');
  }
  if (s.eq) {
    els.eqPreset.value = s.eq.preset;
    s.eq.gains.forEach((g, i) => { eqSliders[i].value = String(g); eqSliders[i].setAttribute('aria-valuetext', fmtDb(g)); eqReadouts[i].textContent = fmtDb(g, true); });
  }
  document.body.dataset.state = s.state;
}
// ---- equalizer: sliders and presets are requests to the Player; what they show comes back in the snapshot --------------------
const EQ_STORE = 'mp3-playback.equalizer';
const fmtDb = (g, short) => (g > 0 ? '+' : g < 0 ? '\u2212' : '') + Math.abs(g) + (short ? '' : ' dB');
const fmtHz = (f) => (f >= 1000 ? `${f / 1000}k` : String(Math.round(f)));
const eqSliders = [], eqReadouts = [];
const applyEq = (request) => {
  player.setEqualizer(request);
  try { localStorage.setItem(EQ_STORE, JSON.stringify(eqSliders.map((sl) => Number(sl.value)))); } catch { /* storage unavailable: the setting lasts for this visit */ }
};
for (const p of [...EQ_PRESETS, { id: 'custom', name: 'Custom' }]) {
  const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; if (p.id === 'custom') o.hidden = true;
  els.eqPreset.append(o);
}
EQ_BANDS.forEach((f, i) => {
  const wrap = document.createElement('label'); wrap.className = 'eq-band';
  const val = document.createElement('span'); val.className = 'eq-val'; val.setAttribute('aria-hidden', 'true');
  const sl = document.createElement('input');
  sl.type = 'range'; sl.min = String(-EQ_MAX_DB); sl.max = String(EQ_MAX_DB); sl.step = '1'; sl.value = '0';
  sl.setAttribute('aria-label', `${f >= 1000 ? f / 1000 + ' kilohertz' : Math.round(f) + ' hertz'}`);
  sl.addEventListener('input', () => applyEq({ gains: eqSliders.map((x) => Number(x.value)) }));
  sl.addEventListener('dblclick', () => { sl.value = '0'; applyEq({ gains: eqSliders.map((x) => Number(x.value)) }); });
  const hz = document.createElement('span'); hz.className = 'eq-hz'; hz.textContent = fmtHz(f); hz.setAttribute('aria-hidden', 'true');
  wrap.append(val, sl, hz);
  eqSliders[i] = sl; eqReadouts[i] = val;
  els.eqBands.append(wrap);
});
els.eqPreset.addEventListener('change', () => applyEq({ preset: els.eqPreset.value }));
$('eq-reset').addEventListener('click', () => applyEq({ preset: 'flat' }));

// The equalizer has its own box under the player; the button in the player shows or hides it. Hiding the box does not switch
// the equalizer off. Whether it is open lives on the button (aria-expanded), which is presentation only.
const EQ_OPEN_STORE = 'mp3-playback.equalizer-open';
const setEqOpen = (open) => {
  els.eqToggle.setAttribute('aria-expanded', String(open));
  els.eqToggle.textContent = open ? 'Hide equalizer' : 'Show equalizer';
  els.eqCard.hidden = !open || els.player.hidden;
};
els.eqToggle.addEventListener('click', () => {
  const open = els.eqToggle.getAttribute('aria-expanded') !== 'true';
  setEqOpen(open);
  try { localStorage.setItem(EQ_OPEN_STORE, open ? '1' : '0'); } catch { /* storage unavailable */ }
});
try { setEqOpen(localStorage.getItem(EQ_OPEN_STORE) === '1'); } catch { setEqOpen(false); }

// ---- spectrum analyzer: its own box, like the equalizer's; showing or hiding it asks the Player for nothing ----------------
// The bars read Player.spectrum(): our own FFT of what the output tap handed to the device (after the equalizer).
const AN_OPEN_STORE = 'mp3-playback.analyzer-open';
const setAnOpen = (open) => {
  els.anToggle.setAttribute('aria-expanded', String(open));
  els.anToggle.textContent = open ? 'Hide analyzer' : 'Show analyzer';
  els.anCard.hidden = !open || els.player.hidden;
};
els.anToggle.addEventListener('click', () => {
  const open = els.anToggle.getAttribute('aria-expanded') !== 'true';
  setAnOpen(open);
  try { localStorage.setItem(AN_OPEN_STORE, open ? '1' : '0'); } catch { /* storage unavailable */ }
});
try { setAnOpen(localStorage.getItem(AN_OPEN_STORE) === '1'); } catch { setAnOpen(false); }

// ---- volume ---------------------------------------------------------------------------------------------------------------
const VOL_STORE = 'mp3-playback.volume';
els.volume.addEventListener('input', () => {
  player.setVolume(Number(els.volume.value) / 100);
  try { localStorage.setItem(VOL_STORE, els.volume.value); } catch { /* storage unavailable: the setting lasts for this visit */ }
});

player.addEventListener('change', (e) => render(e.detail));
render(player.snapshot());
try { const v = localStorage.getItem(VOL_STORE); if (v !== null && v !== '' && Number.isFinite(Number(v))) player.setVolume(Number(v) / 100); } catch { /* nothing saved */ }
try { const saved = JSON.parse(localStorage.getItem(EQ_STORE)); if (Array.isArray(saved)) player.setEqualizer({ gains: saved }); } catch { /* nothing saved */ }

// ---- opening files ------------------------------------------------------------
const chooseFile = () => { els.fileInput.value = ''; els.fileInput.click(); };
$('open-btn').addEventListener('click', chooseFile);
$('open-another').addEventListener('click', chooseFile);
$('error-open').addEventListener('click', chooseFile);
els.fileInput.addEventListener('change', () => { const f = els.fileInput.files[0]; if (f) player.open(f); });

let dragDepth = 0;
const veil = $('dropveil');
window.addEventListener('dragenter', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { dragDepth++; veil.classList.add('on'); } });
window.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) veil.classList.remove('on'); });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault(); dragDepth = 0; veil.classList.remove('on');
  const f = e.dataTransfer?.files?.[0];
  if (f) player.open(f);
});

// ---- transport ---------------------------------------------------------------
els.play.addEventListener('click', () => player.toggle());
$('back').addEventListener('click', () => player.skip(-10));
$('fwd').addEventListener('click', () => player.skip(10));

els.seek.addEventListener('input', () => {
  dragging = true;
  const t = Number(els.seek.value) / 10;
  els.cur.textContent = fmtTime(t);
  dragTime = t;
});
els.seek.addEventListener('change', () => {
  dragging = false;
  player.seek(Number(els.seek.value) / 10);
});
els.seek.addEventListener('keydown', (e) => {
  const step = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5, PageDown: -30, PageUp: 30 }[e.key];
  if (step !== undefined) { e.preventDefault(); player.skip(step); }
  else if (e.key === 'Home') { e.preventDefault(); player.seek(0); }
  else if (e.key === 'End') { e.preventDefault(); player.seek(player.duration); }
});
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement || e.target.tagName === 'SELECT' || e.metaKey || e.ctrlKey || e.altKey) return;
  if (!player.info) return;
  if (e.key === ' ') { e.preventDefault(); player.toggle(); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); player.skip(-5); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); player.skip(5); }
});

// ---- waveform scrubber (loudness overview from our own decoder; playhead = samples handed to the output) --------------
const ctx2d = els.viz.getContext('2d');
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
function drawScrubber() {
  requestAnimationFrame(drawScrubber);
  if (els.player.hidden) return;
  const cv = els.viz;
  const dpr = devicePixelRatio || 1, w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const snap = player.snapshot();
  const dur = snap.duration || 1;
  const t = dragging ? dragTime : snap.position;
  const frac = Math.max(0, Math.min(1, t / dur));
  ctx2d.clearRect(0, 0, w, h);
  const bars = Math.max(40, Math.floor(w / (6 * dpr)));
  const gap = Math.max(1, Math.round(1.5 * dpr)), bw = (w - gap * (bars - 1)) / bars;
  const ov = snap.overview;
  let max = 1e-6;
  if (ov) for (const v of ov.rms) if (v > max) max = v;
  const played = css('--played'), unplayed = css('--unplayed'), now = css('--now');
  for (let i = 0; i < bars; i++) {
    let v = 0.06;
    if (ov) {
      const idx = Math.min(ov.rms.length - 1, Math.floor((i / bars) * ov.rms.length));
      v = ov.fraction >= (idx + 1) / ov.rms.length ? Math.max(0.05, Math.pow(ov.rms[idx] / max, 0.6)) : 0.05;
    }
    const bh = Math.max(3 * dpr, v * h * 0.86);
    const x = i * (bw + gap);
    ctx2d.fillStyle = (i + 0.5) / bars <= frac ? played : unplayed;
    ctx2d.beginPath(); ctx2d.roundRect(x, (h - bh) / 2, bw, bh, Math.min(bw / 2, 2.5 * dpr)); ctx2d.fill();
  }
  // playhead
  ctx2d.fillStyle = now;
  ctx2d.fillRect(Math.round(frac * w) - Math.round(dpr), 0, Math.max(2, Math.round(2 * dpr)), h);
  if (snap.info && snap.info.frameCount) {
    const info = snap.info;
    const frame = Math.min(info.frameCount, Math.floor((snap.position * info.sampleRate + info.skipStart) / info.samplesPerFrame) + 1);
    els.frames.textContent = `frame ${frame.toLocaleString()} of ${info.frameCount.toLocaleString()}`;
  }
}
requestAnimationFrame(drawScrubber);

// ---- analyzer drawing: bars rise at once and fall smoothly; a peak cap holds for half a second, then drops ------------------
const AN_EDGES = bandEdges();
const AN_FLOOR_DB = -84, AN_TOP_DB = -12;  // the display range: a band at or below the floor shows no bar
const AN_LABELS = [[31.25, '31'], [62.5, '63'], [125, '125'], [250, '250'], [500, '500'], [1000, '1k'], [2000, '2k'], [4000, '4k'], [8000, '8k'], [16000, '16k']];
const an = { db: new Float32Array(BAND_COUNT), level: new Float32Array(BAND_COUNT), peak: new Float32Array(BAND_COUNT), hold: new Float64Array(BAND_COUNT), t: 0 };
const anCtx = els.anViz.getContext('2d');
function drawAnalyzer(now) {
  requestAnimationFrame(drawAnalyzer);
  if (els.anCard.hidden) { an.t = 0; return; }
  now = typeof now === 'number' ? now : performance.now();
  const dt = an.t ? Math.min(0.1, (now - an.t) / 1000) : 0;
  an.t = now;
  const sp = player.spectrum();
  if (sp) bandLevels(sp.db, sp.sampleRate, AN_EDGES, an.db); else an.db.fill(-120);
  const cv = els.anViz, dpr = devicePixelRatio || 1;
  const w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
  if (!w || !h) return;
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const labelH = Math.round(18 * dpr), barsH = h - labelH;
  const gap = Math.max(2, Math.round(3 * dpr)), bw = (w - gap * (BAND_COUNT - 1)) / BAND_COUNT, cap = Math.max(2, Math.round(3 * dpr));
  anCtx.clearRect(0, 0, w, h);
  const bar = css('--played'), track = css('--unplayed'), peakCol = css('--now');
  for (let b = 0; b < BAND_COUNT; b++) {
    const target = Math.max(0, Math.min(1, (an.db[b] - AN_FLOOR_DB) / (AN_TOP_DB - AN_FLOOR_DB)));
    an.level[b] = target >= an.level[b] ? target : Math.max(target, an.level[b] - 1.6 * dt);
    if (an.level[b] >= an.peak[b]) { an.peak[b] = an.level[b]; an.hold[b] = now + 500; }
    else if (now > an.hold[b]) an.peak[b] = Math.max(an.level[b], an.peak[b] - 0.6 * dt);
    const x = b * (bw + gap), r = Math.min(bw / 2, 2.5 * dpr);
    anCtx.globalAlpha = 0.35; anCtx.fillStyle = track;
    anCtx.beginPath(); anCtx.roundRect(x, barsH - cap, bw, cap, r); anCtx.fill();
    anCtx.globalAlpha = 1;
    const bh = an.level[b] * (barsH - cap * 2);
    if (bh >= 1) { anCtx.fillStyle = bar; anCtx.beginPath(); anCtx.roundRect(x, barsH - bh, bw, bh, r); anCtx.fill(); }
    if (an.peak[b] > 0.01) { anCtx.fillStyle = peakCol; anCtx.fillRect(x, Math.round(barsH - an.peak[b] * (barsH - cap * 2) - cap * 2), bw, cap); }
  }
  anCtx.fillStyle = css('--muted'); anCtx.font = `${Math.round(11 * dpr)}px system-ui, sans-serif`; anCtx.textAlign = 'center'; anCtx.textBaseline = 'bottom';
  const span = Math.log(BAND_HI / BAND_LO);
  for (const [f, text] of AN_LABELS) anCtx.fillText(text, Math.max(10 * dpr, Math.min(w - 10 * dpr, (Math.log(f / BAND_LO) / span) * w)), h);
}
requestAnimationFrame(drawAnalyzer);

// empty-state motif: a strip of frame ticks
{
  const g = document.getElementById('strip-bars');
  const heights = [14, 26, 40, 22, 48, 34, 18, 44, 30, 52, 24, 38, 16, 46, 28, 36, 20, 50, 32, 42, 12, 34, 26, 44, 18, 40, 30, 22, 48, 28, 36, 16];
  heights.forEach((h, i) => { const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); r.setAttribute('x', String(i * 10 + 2)); r.setAttribute('width', '5'); r.setAttribute('rx', '2'); r.setAttribute('y', String(32 - h / 2)); r.setAttribute('height', String(h)); if (i < 11) r.setAttribute('class', 'on'); g.append(r); });
}
