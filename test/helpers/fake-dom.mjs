// Minimal stub DOM for loading web/app.js in Node: elements that record handlers, text, attributes and children.
export class FakeEl {
  constructor(id) {
    this.id = id; this.hidden = false; this.textContent = ''; this.value = ''; this.max = ''; this.dataset = {}; this.attrs = {}; this.children = [];
    this.handlers = {}; this.files = []; this.clientWidth = 600; this.clientHeight = 100; this.width = 0; this.height = 0; this.style = { setProperty() {} };
    const cls = new Set(); this.classList = { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) };
    this.clicked = 0;
  }
  addEventListener(type, fn) { (this.handlers[type] ||= []).push(fn); }
  fire(type, ev = {}) { const e = { target: this, preventDefault() { this.prevented = true; }, ...ev }; for (const fn of this.handlers[type] || []) fn(e); return e; }
  click() { this.clicked++; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k]; }
  append(...c) { this.children.push(...c); }
  replaceChildren(...c) { this.children = c; }
  getContext() { return new Proxy({}, { get: (t, p) => (p in t ? t[p] : () => {}), set: (t, p, v) => { t[p] = v; return true; } }); }
}
export class FakeButton extends FakeEl {}
export class FakeInput extends FakeEl {}

export function installDom() {
  const els = {};
  const kinds = { play: FakeButton, back: FakeButton, fwd: FakeButton, 'open-btn': FakeButton, 'open-another': FakeButton, 'error-open': FakeButton, seek: FakeInput, 'file-input': FakeInput };
  const get = (id) => (els[id] ||= new (kinds[id] || FakeEl)(id));
  const winHandlers = {};
  const rafs = [];
  globalThis.document = {
    getElementById: get, createElement: (t) => new FakeEl(t), createElementNS: (ns, t) => new FakeEl(t),
    documentElement: new FakeEl('html'), body: new FakeEl('body'), title: '',
  };
  globalThis.window = { mp3playback: undefined, addEventListener: (t, fn) => { (winHandlers[t] ||= []).push(fn); } };
  globalThis.HTMLButtonElement = FakeButton; globalThis.HTMLInputElement = FakeInput;
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => '#000' });
  globalThis.requestAnimationFrame = (fn) => { rafs.push(fn); };
  globalThis.devicePixelRatio = 1;
  return {
    el: get, rafs,
    fireWindow: (type, ev = {}) => { const e = { target: document.body, preventDefault() { this.prevented = true; }, ...ev }; for (const fn of winHandlers[type] || []) fn(e); return e; },
  };
}
