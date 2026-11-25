// Builds the master SVG from the editable asset files (docs/demo/assets/*.svg, injected as window.ASSETS strings by build.mjs).
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const parse = (s) => new DOMParser().parseFromString(s, 'image/svg+xml').documentElement;
  const A = window.ASSETS;
  const bg = parse(A.bg), marta = parse(A.marta), laptop = parse(A.laptop), props = parse(A.props);
  const stage = document.getElementById('stage');
  const g = (id, parent) => { const e = document.createElementNS(NS, 'g'); e.id = id; (parent || stage).append(e); return e; };
  const take = (svg, parent) => { for (const n of [...svg.childNodes]) if (n.nodeType === 1) parent.append(document.importNode(n, true)); };
  const defs = document.createElementNS(NS, 'defs');
  defs.innerHTML = '<clipPath id="screen-clip"><rect x="556" y="286" width="308" height="176" rx="4"/></clipPath>';
  stage.append(defs);
  const cam = g('cam');
  take(bg, g('layer-bg', cam));
  const back = g('layer-back', cam);
  for (const id of ['note', 'mug']) back.append(document.importNode(props.getElementById(id), true));
  take(marta, g('layer-marta', cam));
  const lg = g('laptop-g', cam);
  take(laptop, lg);
  const sc = g('screen-content', lg); sc.setAttribute('clip-path', 'url(#screen-clip)');
  const front = g('layer-front', cam);
  for (const id of ['usb', 'guitar', 'bulb']) front.append(document.importNode(props.getElementById(id), true));
  for (let i = 1; i <= 3; i++) { const c = document.importNode(props.getElementById('note-a'), true); c.id = 'note-a-' + i; front.append(c); }
  for (let i = 1; i <= 2; i++) { const c = document.importNode(props.getElementById('sparkle'), true); c.id = 'sparkle-' + i; front.append(c); }
  const hidden = g('hidden-parts', stage); hidden.setAttribute('display', 'none'); hidden.append(document.importNode(props.getElementById('spinner'), true));

  const fadeIn = document.createElementNS(NS, 'rect'); fadeIn.id = 'fade-in'; for (const [k, v] of Object.entries({ width: 1280, height: 720, fill: '#101c26', opacity: 0 })) fadeIn.setAttribute(k, v); stage.append(fadeIn);
  const tc = g('title-card'); tc.setAttribute('opacity', 0);
  const r = document.createElementNS(NS, 'rect'); for (const [k, v] of Object.entries({ width: 1280, height: 720, fill: '#101c26' })) r.setAttribute(k, v); tc.append(r);
  for (let i = 0; i < 7; i++) { const b = document.createElementNS(NS, 'rect'); b.id = 'tbar-' + i; for (const [k, v] of Object.entries({ x: 640 - 3 * 30 - 8 + i * 30, y: 300, width: 16, height: 40, rx: 8, fill: '#5fd6bd' })) b.setAttribute(k, v); tc.append(b); }
  const txt = (id, y, size, fill, weight, str) => { const t = document.createElementNS(NS, 'text'); t.id = id; for (const [k, v] of Object.entries({ x: 640, y, 'text-anchor': 'middle', 'font-size': size, 'font-weight': weight, fill, 'font-family': 'Segoe UI Variable Display, Segoe UI, Arial', opacity: 0 })) t.setAttribute(k, v); t.textContent = str; tc.append(t); };
  txt('t-word', 470, 88, '#e8f0f4', 700, 'mp3-playback');
  txt('t-line', 545, 38, '#9bb1be', 400, 'Open an MP3. Hear it. Pause, resume, jump.');
  txt('t-sub', 605, 24, '#5fd6bd', 400, 'Its MP3 decoder is written from scratch.');
  const fade = document.createElementNS(NS, 'rect'); fade.id = 'fade'; for (const [k, v] of Object.entries({ width: 1280, height: 720, fill: '#101c26', opacity: 0 })) fade.setAttribute(k, v); stage.append(fade);
})();
