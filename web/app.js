import { Player } from '/player.js';

const $ = (id) => document.getElementById(id);
const player = new Player();
window.mp3playback = { player }; // handle for the verification harness

const els = {
  empty: $('empty'), player: $('player'), error: $('error'), fileInput: $('file-input'), title: $('title'), artist: $('artist'),
  format: $('format'), seek: $('seek'), cur: $('time-current'), tot: $('time-total'), play: $('play'), status: $('status'),
  viz: $('viz'), frames: $('frame-readout'),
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
  document.body.dataset.state = s.state;
}
player.addEventListener('change', (e) => render(e.detail));
render(player.snapshot());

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
  if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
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

// empty-state motif: a strip of frame ticks
{
  const g = document.getElementById('strip-bars');
  const heights = [14, 26, 40, 22, 48, 34, 18, 44, 30, 52, 24, 38, 16, 46, 28, 36, 20, 50, 32, 42, 12, 34, 26, 44, 18, 40, 30, 22, 48, 28, 36, 16];
  heights.forEach((h, i) => { const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); r.setAttribute('x', String(i * 10 + 2)); r.setAttribute('width', '5'); r.setAttribute('rx', '2'); r.setAttribute('y', String(32 - h / 2)); r.setAttribute('height', String(h)); if (i < 11) r.setAttribute('class', 'on'); g.append(r); });
}
