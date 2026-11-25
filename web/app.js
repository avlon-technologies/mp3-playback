import { Player } from '/player.js';

const $ = (id) => document.getElementById(id);
const player = new Player();
window.mp3playback = { player }; // handle for the verification harness

const els = {
  empty: $('empty'), player: $('player'), error: $('error'), fileInput: $('file-input'), title: $('title'), artist: $('artist'),
  format: $('format'), seek: $('seek'), cur: $('time-current'), tot: $('time-total'), play: $('play'), status: $('status'),
  viz: $('viz'),
};

const fmtTime = (s) => {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};

function chips(info) {
  const out = [`${info.version} Layer III`, `${(info.sampleRate / 1000).toString().replace(/\.0$/, '')} kHz`, info.modeName];
  out.push(info.vbr ? `VBR ${info.minBitrate}-${info.maxBitrate} kbps` : `CBR ${info.bitrateKbps} kbps`);
  return out;
}

const ERROR_HINTS = {
  'not-mp3': 'Choose a file that ends in .mp3 and contains MPEG audio.',
  unsupported: 'Only MP3 (MPEG Layer III) is supported.',
  corrupt: 'The file may be damaged or incomplete.',
};

let dragging = false;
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
    els.format.replaceChildren(...chips(s.info).map((t) => Object.assign(document.createElement('li'), { textContent: t })));
    els.seek.max = String(Math.round(s.info.duration * 10));
    els.tot.textContent = fmtTime(s.info.duration);
    document.title = `${els.title.textContent} - mp3-playback`;
  }
  if (!dragging) {
    const t = s.position;
    els.seek.value = String(Math.round(t * 10));
    els.seek.style.setProperty('--fill', (s.info.duration ? (t / s.info.duration) * 100 : 0) + '%');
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
  els.seek.style.setProperty('--fill', (player.duration ? (t / player.duration) * 100 : 0) + '%');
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

// ---- level display (reads the output tap's analyser; purely visual) ---------------
const ctx2d = els.viz.getContext('2d');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
function frame() {
  requestAnimationFrame(frame);
  const cv = els.viz;
  if (els.player.hidden) return;
  const dpr = devicePixelRatio || 1, w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  ctx2d.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement);
  ctx2d.fillStyle = css.getPropertyValue('--accent').trim() || '#f5a524';
  const bars = Math.max(24, Math.floor(w / (10 * dpr)));
  const a = player.analyser;
  let data = null;
  if (a && player.state === 'playing' && !reduce) { data = new Uint8Array(a.frequencyBinCount); a.getByteFrequencyData(data); }
  const gap = 3 * dpr, bw = (w - gap * (bars - 1)) / bars;
  for (let i = 0; i < bars; i++) {
    let v = 0.04;
    if (data) { const idx = Math.floor(Math.pow(i / bars, 1.7) * data.length * 0.75); v = Math.max(0.04, data[idx] / 255); }
    const bh = Math.max(3 * dpr, v * h);
    ctx2d.globalAlpha = data ? 0.9 : 0.35;
    ctx2d.beginPath();
    ctx2d.roundRect(i * (bw + gap), h - bh, bw, bh, Math.min(bw / 2, 4 * dpr));
    ctx2d.fill();
  }
}
requestAnimationFrame(frame);
