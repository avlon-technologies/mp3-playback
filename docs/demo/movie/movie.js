// Scripted 2D animation for the promo. Pure function of time: render(scene, t) positions every element of the SVG built from
// docs/demo/assets/*.svg (inlined by build.mjs). Edit keyframes here, rerun `node docs/demo/build.mjs render` to regenerate the movie.
// `TIMING` (injected by build.mjs) holds the measured narration durations, so the animation always follows the voice.

const $ = (id) => document.getElementById(id);
const lerp = (a, b, u) => a + (b - a) * u;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
const kf = (t, pts) => {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 0; i < pts.length - 1; i++) {
    if (t <= pts[i + 1][0]) return lerp(pts[i][1], pts[i + 1][1], ease((t - pts[i][0]) / (pts[i + 1][0] - pts[i][0])));
  }
  return pts[pts.length - 1][1];
};
const show = (id, on) => { const e = $(id); if (e) e.setAttribute('opacity', on ? 1 : 0); };
const setT = (id, tf) => { const e = $(id); if (e) e.setAttribute('transform', tf); };

function face({ eyes = 'open', brows = 'neutral', mouth = 'flat' }) {
  for (const e of ['open', 'squint', 'happy']) show('eyes-' + e, e === eyes);
  for (const b of ['neutral', 'frown', 'up']) show('brows-' + b, b === brows);
  for (const m of ['flat', 'grimace', 'open', 'smile']) show('mouth-' + m, m === mouth);
}
function arm(which, shoulder, ctrl, hand) {
  $('arm-' + which).setAttribute('d', `M${shoulder[0]} ${shoulder[1]} Q${ctrl[0]} ${ctrl[1]} ${hand[0]} ${hand[1]}`);
  const h = $('hand-' + which); h.setAttribute('cx', hand[0]); h.setAttribute('cy', hand[1]);
}
const SHL = [270, 410], SHR = [390, 410];

// ---- screen contents (drawn once into #screen-content, toggled per frame) ------------------------------------
const NS = 'http://www.w3.org/2000/svg';
function el(tag, attrs, parent) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; }
let screens = null;
function buildScreens() {
  const root = $('screen-content');
  const mk = (id) => el('g', { id, opacity: 0 }, root);
  const idle = mk('scr-idle');
  el('rect', { x: 556, y: 286, width: 308, height: 176, fill: '#2a6f87' }, idle);
  for (let i = 0; i < 4; i++) { el('rect', { x: 576 + i * 44, y: 304, width: 28, height: 22, rx: 4, fill: '#e8c46a' }, idle); }
  const old = mk('scr-old');
  el('rect', { x: 556, y: 286, width: 308, height: 176, fill: '#d8dde0' }, old);
  el('rect', { x: 566, y: 296, width: 288, height: 156, fill: '#f6f7f8', stroke: '#8a949a' }, old);
  el('rect', { x: 566, y: 296, width: 288, height: 22, fill: '#53606a' }, old);
  const t1 = el('text', { x: 574, y: 312, fill: '#fff', 'font-size': 13, 'font-family': 'Segoe UI, Arial', 'font-weight': 700 }, old); t1.textContent = 'OldPlayer 9';
  const t2 = el('text', { x: 580, y: 352, fill: '#222', 'font-size': 15, 'font-family': 'Segoe UI, Arial' }, old); t2.textContent = 'Installing codec pack...';
  el('rect', { x: 580, y: 368, width: 260, height: 16, fill: '#fff', stroke: '#8a949a' }, old);
  el('rect', { x: 581, y: 369, width: 8, height: 14, fill: '#4a90d9' }, old);
  const t3 = el('text', { x: 580, y: 410, fill: '#666', 'font-size': 12, 'font-family': 'Segoe UI, Arial' }, old); t3.textContent = '3%  - please wait, do not close';
  const spin = el('g', { id: 'scr-spin', transform: 'translate(820 420) scale(.7)' }, old); spin.innerHTML = $('spinner').innerHTML;
  const err = mk('scr-err');
  el('rect', { x: 596, y: 326, width: 228, height: 100, rx: 6, fill: '#fff', stroke: '#c2392f', 'stroke-width': 3 }, err);
  el('circle', { cx: 628, cy: 362, r: 15, fill: '#c2392f' }, err);
  const x = el('text', { x: 628, y: 369, 'text-anchor': 'middle', fill: '#fff', 'font-size': 20, 'font-family': 'Segoe UI, Arial', 'font-weight': 700 }, err); x.textContent = 'X';
  const e1 = el('text', { x: 654, y: 358, fill: '#222', 'font-size': 15, 'font-family': 'Segoe UI, Arial', 'font-weight': 700 }, err); e1.textContent = 'Unsupported';
  const e2 = el('text', { x: 654, y: 376, fill: '#222', 'font-size': 15, 'font-family': 'Segoe UI, Arial', 'font-weight': 700 }, err); e2.textContent = 'format';
  el('rect', { x: 740, y: 394, width: 70, height: 22, rx: 4, fill: '#e3e7ea', stroke: '#8a949a' }, err);
  const ok = el('text', { x: 775, y: 410, 'text-anchor': 'middle', fill: '#222', 'font-size': 13, 'font-family': 'Segoe UI, Arial' }, err); ok.textContent = 'OK';
  const br = mk('scr-browser'); // mirrors the real app's empty state (dark theme) so the zoom reads as "into the app"
  el('rect', { x: 556, y: 286, width: 308, height: 176, fill: '#101c26' }, br);
  el('rect', { x: 566, y: 296, width: 288, height: 156, rx: 6, fill: '#172733', stroke: '#2f4859' }, br);
  for (let i = 0; i < 16; i++) { const h = [10, 18, 28, 16, 34, 24, 12, 30, 20, 36, 16, 26, 12, 32, 22, 26][i]; el('rect', { x: 578 + i * 17, y: 322 - h / 2, width: 8, height: h, rx: 2, fill: i < 6 ? '#5fd6bd' : '#3a5567' }, br); }
  const h1 = el('text', { x: 580, y: 370, fill: '#e8f0f4', 'font-size': 19, 'font-family': 'Segoe UI, Arial', 'font-weight': 700 }, br); h1.textContent = 'Open an MP3 and listen';
  el('rect', { x: 580, y: 384, width: 142, height: 28, rx: 6, fill: '#5fd6bd' }, br);
  const b1 = el('text', { x: 651, y: 403, 'text-anchor': 'middle', fill: '#0a1a22', 'font-size': 13, 'font-family': 'Segoe UI, Arial', 'font-weight': 700 }, br); b1.textContent = 'Choose an MP3 file';
  const app = mk('scr-app'); // still of the real app, injected by build.mjs
  if (window.APP_STILL) { el('image', { href: window.APP_STILL, x: 556, y: 286, width: 308, height: 176, preserveAspectRatio: 'xMidYMid slice' }, app); }
  screens = { idle, old, err, br, app };
}
function setScreen(...names) { for (const k in screens) screens[k].setAttribute('opacity', names.includes(k) ? 1 : 0); }

// ---- camera ----------------------------------------------------------------------------------------------------------
const SCREEN_C = [710, 374];
function camera(s) { // s = 1 full desk, ~4.05 = screen fills the frame
  const tx = 640 - s * SCREEN_C[0] * (s > 1 ? 1 : 0) - (s > 1 ? 0 : 0);
  const k = clamp((s - 1) / 3.05);
  const cx = lerp(640, SCREEN_C[0], k), cy = lerp(360, SCREEN_C[1], k);
  setT('cam', `translate(${640 - s * cx} ${360 - s * cy}) scale(${s})`);
  void tx;
}

function common(t) {
  // wall clock: hands advance; `rush` speeds it up
  const rush = window.__rush || 0;
  $('clock-min').setAttribute('transform', `rotate(${t * 6 + rush} 1050 140)`);
  $('clock-hour').setAttribute('transform', `rotate(${t * 0.5 + rush / 12} 1050 140)`);
  $('steam').setAttribute('transform', `translate(0 ${-((t * 14) % 10)})`);
  $('steam').setAttribute('opacity', 0.35 + 0.4 * Math.abs(Math.sin(t * 1.3)));
}

function typing(t, a) {
  const y = 468 + Math.sin(t * 15) * 4;
  arm('r', SHR, [420 + Math.sin(t * 9) * 4, 470], [500 + Math.sin(t * 7) * 6, y]);
  arm('l', SHL, [250, 470], [330, 474]);
}

// ---- scene 1: the problem ------------------------------------------------------------------------------------------------
function scene1(t) {
  const A = TIMING.s1; // start offsets of sentences 1..4 in this scene
  const end = TIMING.s1_len;
  show('title-card', false); show('fade', false); show('guitar', true); show('bulb', false); show('headphones', false); show('sweat', false);
  show('note-a-1', false); show('note-a-2', false); show('note-a-3', false); show('sparkle-1', false); show('sparkle-2', false);
  $('note-check').setAttribute('stroke-dashoffset', 90);
  setT('guitar', 'translate(1190 520) rotate(8)');
  camera(1);
  window.__rush = t > A[2] ? Math.pow(t - A[2], 2) * 18 : 0;
  common(t);
  let f = { eyes: 'open', brows: 'neutral', mouth: 'flat' };
  let headDy = 0, headDx = 0;
  setScreen('idle');
  show('usb', true);
  const usbX = kf(t, [[A[1] + 0.2, 1010], [A[1] + 1.4, 872]]), usbY = kf(t, [[A[1] + 0.2, 478], [A[1] + 1.4, 468]]);
  setT('usb', `translate(${usbX} ${usbY})`);
  typing(t, A);
  if (t >= A[0] && t < A[1]) { f = { eyes: 'open', brows: t > A[0] + 2.5 ? 'up' : 'neutral', mouth: t > A[0] + 0.6 && t < A[0] + 4.4 ? ((Math.floor(t * 5) % 2) ? 'open' : 'flat') : 'flat' }; }
  if (t >= A[1] + 1.4) setScreen('old');
  if (t >= A[1]) { f = { eyes: 'open', brows: 'frown', mouth: 'flat' }; headDx = kf(t, [[A[1], 0], [A[1] + 1, 8]]); headDy = kf(t, [[A[1], 0], [A[1] + 1, 6]]); }
  if (t >= A[1] + 1.4 && t < A[2]) $('scr-spin').setAttribute('transform', `translate(820 420) scale(.7) rotate(${t * 360})`);
  // sentence 3: error dialog, hands to head
  let hk = 0;
  if (t >= A[2]) { setScreen('old', 'err'); f = { eyes: 'squint', brows: 'frown', mouth: 'grimace' }; show('sweat', t > A[2] + 0.6); hk = ease(clamp((t - A[2]) / 0.9)); }
  if (t >= A[2] && t < A[3]) {
    arm('l', SHL, [lerp(250, 196, hk), lerp(470, 330, hk)], [lerp(330, 278, hk), lerp(474, 262, hk)]);
    arm('r', SHR, [lerp(420, 464, hk), lerp(470, 330, hk)], [lerp(500, 382, hk), lerp(468, 262, hk)]);
    const sh = Math.sin(t * 40) * Math.max(0, 1 - (t - A[2]) / 0.5) * 5; setT('laptop-g', `translate(${sh} 0)`);
    headDy = Math.sin(t * 3) * 2 + 5;
  } else setT('laptop-g', 'translate(0 0)');
  // sentence 4: idea
  if (t >= A[3]) {
    const u = clamp((t - A[3]) / 1.0);
    arm('l', SHL, [lerp(196, 250, u), lerp(330, 470, u)], [lerp(278, 330, u), lerp(262, 474, u)]);
    arm('r', SHR, [lerp(464, 420, u), lerp(330, 470, u)], [lerp(382, 500, u), lerp(262, 468, u)]);
    f = { eyes: 'open', brows: 'up', mouth: t > A[3] + 2.6 ? 'smile' : 'open' };
    const b = clamp((t - (A[3] + 0.9)) / 0.35); show('bulb', t > A[3] + 0.9);
    setT('bulb', `translate(330 150) scale(${ease(b) * (1 + 0.12 * Math.sin(t * 8))})`);
    show('sweat', false);
    if (t >= A[3] + 1.8) setScreen('br');
    typing(t, A);
    if (u < 1) { arm('r', SHR, [lerp(464, 420, u), lerp(330, 470, u)], [lerp(382, 500, u), lerp(468, 468, u)]); }
    // camera dives into the screen at the end
    camera(kf(t, [[end - 2.2, 1], [end - 0.1, 4.05]]));
  }
  face(f);
  setT('head', `translate(${headDx} ${headDy})`);
  setT('torso', `translate(${headDx * 0.3} ${headDy * 0.3})`);
  show('fade-in', t < 0.5); $('fade-in').setAttribute('opacity', clamp(1 - t / 0.5));
}

// ---- scene 3: what changed --------------------------------------------------------------------------------------------------
function scene3(t) {
  const A = TIMING.s3, end = TIMING.s3_len;
  show('title-card', false); show('bulb', false); show('sweat', false); show('usb', false);
  window.__rush = -t * 0; // clock calm
  common(t + 200);
  setScreen('app');
  setT('laptop-g', 'translate(0 0)');
  camera(kf(t, [[0, 4.05], [1.4, 1]]));
  const beat = Math.abs(Math.sin(t * Math.PI * 2 * 1.0)); // 120 bpm nod
  const guitarIn = ease(clamp((t - (A[1] + 2.0)) / 1.4));
  const tickU = clamp((t - (A[1] + 0.4)) / 1.0);
  let f = { eyes: 'happy', brows: 'neutral', mouth: 'smile' };
  show('headphones', t < A[1] + 1.8);
  let hdy = -beat * 5;
  // arms: right raised in a thumbs-up wave, then reaches the note to tick it
  if (t < A[1] + 0.4) {
    arm('l', SHL, [250, 470 + Math.sin(t * 12) * 3], [330, 474 + Math.sin(t * 12) * 4]);
    arm('r', SHR, [440, 360], [462 - Math.sin(t * 6) * 8, 330 + Math.sin(t * 6) * 6]);
  } else if (t < A[1] + 2.0) {
    const u = ease(tickU);
    arm('r', SHR, [lerp(440, 520, u), lerp(360, 250, u)], [lerp(462, 640, u), lerp(330, 232, u)]);
    arm('l', SHL, [250, 470], [330, 474]);
  } else {
    const u = ease(clamp((t - (A[1] + 2.0)) / 1.0));
    arm('r', SHR, [lerp(520, 430, u), lerp(250, 450, u)], [lerp(640, 360, u), lerp(232, 462 + Math.sin(t * 14) * 7, u)]);
    arm('l', SHL, [lerp(250, 290, u), lerp(470, 460, u)], [lerp(330, 320, u), lerp(474, 410, u)]);
  }
  $('note-check').setAttribute('stroke-dashoffset', 90 * (1 - ease(clamp((t - (A[1] + 1.2)) / 0.7))));
  show('sparkle-1', t > A[1] + 1.8 && t < A[1] + 2.6); show('sparkle-2', t > A[1] + 1.9 && t < A[1] + 2.7);
  setT('sparkle-1', `translate(700 250) scale(${1 + Math.sin(t * 12) * 0.2})`); setT('sparkle-2', `translate(770 190) scale(${0.8 + Math.sin(t * 10) * 0.2})`);
  setT('guitar', `translate(${lerp(1190, 330, guitarIn)} ${lerp(520, 520, guitarIn)}) rotate(${lerp(8, -62, guitarIn)})`);
  // music notes float from the laptop while the chorus plays
  for (let i = 1; i <= 3; i++) {
    const p = ((t * 0.5 + i / 3) % 1); show('note-a-' + i, t < A[1] + 2.4);
    setT('note-a-' + i, `translate(${620 + i * 90 + Math.sin(p * 6 + i) * 20} ${290 - p * 200}) scale(${1.2 - p * 0.3})`);
    $('note-a-' + i).setAttribute('opacity', t < A[1] + 2.4 ? Math.sin(p * Math.PI) : 0);
  }
  if (t > A[1] + 3.0) f = { eyes: 'happy', brows: 'up', mouth: 'open' };
  face(f);
  setT('head', `translate(0 ${hdy})`); setT('torso', `translate(0 ${hdy * 0.3})`);
  $('fade').setAttribute('opacity', clamp((t - (end - 0.9)) / 0.9));
  $('fade-in').setAttribute('opacity', 0);
}

// ---- scene 4: title ------------------------------------------------------------------------------------------------------------------
function scene4(t) {
  const end = TIMING.s4_len;
  show('title-card', true); show('fade', false); $('fade-in').setAttribute('opacity', 0);
  camera(1);
  const k = clamp(t / 0.9);
  for (let i = 0; i < 7; i++) {
    const base = [26, 44, 62, 80, 62, 44, 26][i];
    const h = base * (0.75 + 0.25 * Math.sin(t * 5 + i * 0.9)) * ease(clamp((t - i * 0.06) / 0.5));
    const r = $('tbar-' + i); r.setAttribute('y', 330 - h / 2); r.setAttribute('height', h);
    r.setAttribute('fill', t > 5.4 + i * 0.05 ? '#5fd6bd' : (i < 3 ? '#5fd6bd' : '#3a5567'));
  }
  const w = ease(clamp((t - 0.5) / 0.8)); $('t-word').setAttribute('opacity', w); $('t-word').setAttribute('transform', `translate(0 ${(1 - w) * 14})`);
  const l = ease(clamp((t - 2.6) / 0.8)); $('t-line').setAttribute('opacity', l); $('t-line').setAttribute('transform', `translate(0 ${(1 - l) * 10})`);
  const s = ease(clamp((t - 5.2) / 0.8)); $('t-sub').setAttribute('opacity', s * 0.9);
  $('fade').setAttribute('opacity', clamp((t - (end - 0.8)) / 0.8));
}

window.render = function (scene, t) {
  if (!screens) buildScreens();
  ({ s1: scene1, s3: scene3, s4: scene4 })[scene](t);
};
