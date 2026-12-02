// Stand-in for web/player.js used by the UI single-writer test: a Proxy that records every method call, every property read and
// every attempted assignment/definition/deletion made by the UI code. Snapshots are deep-frozen, so the UI cannot mutate them either.
export const log = { calls: [], gets: [], sets: [] };
const listeners = [];
let snap = null;
const freeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const k of Object.keys(o)) freeze(o[k]); } return o; };

export function setSnapshot(s) { snap = freeze(s); }
export function emitChange(s) { setSnapshot(s); for (const fn of listeners) fn({ detail: snap }); }

const rec = (name) => (...args) => { log.calls.push([name, ...args.map((a) => (a && a.name ? { file: a.name } : a))]); };
const core = {
  open: rec('open'), play: rec('play'), pause: rec('pause'), toggle: rec('toggle'), seek: rec('seek'), skip: rec('skip'), setEqualizer: rec('setEqualizer'), setVolume: rec('setVolume'),
  snapshot: () => snap,
  spectrum: () => { log.spectrumReads = (log.spectrumReads || 0) + 1; return null; }, // a read for the analyzer display, not a request
  addEventListener: (type, fn) => { log.calls.push(['addEventListener', type]); if (type === 'change') listeners.push(fn); },
  get info() { return snap && snap.info; },
  get duration() { return snap ? snap.duration : 0; },
};

export class Player {
  constructor() {
    return new Proxy(core, {
      get: (t, prop) => { if (typeof prop === 'string') log.gets.push(prop); return Reflect.get(t, prop); },
      set: (t, prop, value) => { log.sets.push(['set', String(prop), value]); return true; },
      defineProperty: (t, prop) => { log.sets.push(['define', String(prop)]); return true; },
      deleteProperty: (t, prop) => { log.sets.push(['delete', String(prop)]); return true; },
    });
  }
}
