// Conformance test for the business rule SingleWriterTransportState: only the Player mutates transport state, current track and epoch;
// the UI (web/app.js) issues requests and renders snapshots and holds none of that state. web/app.js is loaded unmodified (its absolute
// '/player.js' import is pointed at a recording Proxy stand-in) with a stub DOM, then every UI action is driven.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { installDom } from './helpers/fake-dom.mjs';
import { log, emitChange, setSnapshot } from './helpers/player-spy.mjs';

const INFO = { version: 'MPEG-1', sampleRate: 44100, modeName: 'stereo', vbr: false, bitrateKbps: 128, minBitrate: 128, maxBitrate: 128, totalSamples: 441000, duration: 10, frameCount: 383, samplesPerFrame: 1152, skipStart: 0, id3: {}, truncated: false };
const snap = (state, position = 0, extra = {}) => ({ state, position, duration: 10, info: INFO, fileName: 'a.mp3', error: null, concealed: 0, underruns: 0, overview: null, eq: { preset: 'flat', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, volume: 1, ...extra });
const appSource = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');

setSnapshot(snap('paused'));
const dom = installDom();
const spyUrl = new URL('./helpers/player-spy.mjs', import.meta.url).href;
const eqUrl = new URL('../web/equalizer.js', import.meta.url).href;
const spUrl = new URL('../web/spectrum.js', import.meta.url).href;
const dir = mkdtempSync(join(tmpdir(), 'mp3pb-ui-'));
writeFileSync(join(dir, 'app.mjs'), appSource.replace("from '/player.js'", `from '${spyUrl}'`).replace("from '/equalizer.js'", `from '${eqUrl}'`).replace("from '/spectrum.js'", `from '${spUrl}'`));
await import(pathToFileURL(join(dir, 'app.mjs')).href);
const calls = () => log.calls.filter((c) => c[0] !== 'addEventListener' && c[0] !== 'snapshot');
const reset = () => { log.calls.length = 0; };
const key = (k) => ({ key: k });

test('the UI is wired to the Player only through its public methods and a change listener', () => {
  assert.ok(window.mp3playback.player, 'the harness handle exposes the Player object, not a copy of its state');
  assert.deepEqual(log.calls.filter((c) => c[0] === 'addEventListener'), [['addEventListener', 'change']]);
  assert.ok(log.gets.includes('snapshot'), 'initial render reads a snapshot');
});

test('each UI action issues exactly the matching Player request and nothing else', () => {
  // open: the buttons only open the file picker; the chosen or dropped file goes to player.open
  for (const id of ['open-btn', 'open-another', 'error-open']) { reset(); dom.el(id).fire('click'); assert.deepEqual(calls(), [], id + ' only opens the file picker'); }
  assert.ok(dom.el('file-input').clicked >= 3);
  reset(); dom.el('file-input').files = [{ name: 'song.mp3' }]; dom.el('file-input').fire('change');
  assert.deepEqual(calls(), [['open', { file: 'song.mp3' }]]);
  reset(); dom.fireWindow('drop', { dataTransfer: { files: [{ name: 'dropped.mp3' }] } });
  assert.deepEqual(calls(), [['open', { file: 'dropped.mp3' }]]);
  // play/pause toggle by button and by Space
  reset(); dom.el('play').fire('click'); assert.deepEqual(calls(), [['toggle']]);
  reset(); const sp = dom.fireWindow('keydown', key(' ')); assert.deepEqual(calls(), [['toggle']]); assert.equal(sp.prevented, true);
  // +-10 s buttons and +-5 s keys
  reset(); dom.el('back').fire('click'); dom.el('fwd').fire('click'); assert.deepEqual(calls(), [['skip', -10], ['skip', 10]]);
  reset(); dom.fireWindow('keydown', key('ArrowLeft')); dom.fireWindow('keydown', key('ArrowRight')); assert.deepEqual(calls(), [['skip', -5], ['skip', 5]]);
  // seek bar: dragging only previews, release commits one seek request with the slider value in seconds
  reset(); dom.el('seek').value = '425'; dom.el('seek').fire('input');
  assert.deepEqual(calls(), [], 'dragging asks the Player for nothing');
  assert.equal(dom.el('time-current').textContent, '0:42', 'the preview time is presentation only');
  dom.el('seek').fire('change'); assert.deepEqual(calls(), [['seek', 42.5]]);
  // seek bar keys
  reset(); const k = dom.el('seek');
  for (const name of ['ArrowRight', 'ArrowLeft', 'PageUp', 'PageDown', 'Home', 'End']) k.fire('keydown', key(name));
  assert.deepEqual(calls(), [['skip', 5], ['skip', -5], ['skip', 30], ['skip', -30], ['seek', 0], ['seek', 10]]);
  // window keys are ignored when a button/input has focus or a modifier is held
  reset(); dom.fireWindow('keydown', { key: ' ', target: dom.el('play') }); dom.fireWindow('keydown', { key: ' ', ctrlKey: true });
  assert.deepEqual(calls(), []);
});

test('equalizer: sliders, preset list and Reset each issue one setEqualizer request; the display comes from the snapshot', () => {
  const sliders = dom.el('eq-bands').children.map((label) => label.children[1]);
  assert.equal(sliders.length, 10, 'ten band sliders');
  const options = dom.el('eq-preset').children.map((o) => o.value);
  assert.ok(options.includes('soft-rock') && options.includes('classical') && options.includes('flat'));
  reset(); dom.el('eq-preset').value = 'classical'; dom.el('eq-preset').fire('change');
  assert.deepEqual(calls(), [['setEqualizer', { preset: 'classical' }]]);
  reset(); sliders[0].value = '6'; sliders[0].fire('input');
  assert.deepEqual(calls(), [['setEqualizer', { gains: [6, 0, 0, 0, 0, 0, 0, 0, 0, 0] }]]);
  reset(); dom.el('eq-reset').fire('click');
  assert.deepEqual(calls(), [['setEqualizer', { preset: 'flat' }]]);
  // what is shown is the Player's setting, not what the UI last asked for
  emitChange(snap('playing', 1, { eq: { preset: 'custom', gains: [3, -2, 0, 0, 0, 0, 0, 0, 0, 12] } }));
  assert.equal(dom.el('eq-preset').value, 'custom');
  assert.deepEqual(sliders.map((s) => s.value), ['3', '-2', '0', '0', '0', '0', '0', '0', '0', '12']);
  assert.equal(sliders[0].attrs['aria-valuetext'], '+3 dB');
  emitChange(snap('paused', 3));
  assert.equal(dom.el('eq-preset').value, 'flat');
  assert.equal(sliders[0].value, '0');
});

test('the equalizer box is separate, hidden until asked for, and showing or hiding it asks the Player for nothing', () => {
  const card = dom.el('eq-card'), btn = dom.el('eq-toggle');
  emitChange(snap('playing', 1));
  assert.equal(card.hidden, true, 'hidden by default');
  assert.equal(btn.textContent, 'Show equalizer');
  reset(); btn.fire('click');
  assert.equal(card.hidden, false); assert.equal(btn.attrs['aria-expanded'], 'true'); assert.equal(btn.textContent, 'Hide equalizer');
  emitChange(snap('paused', 2));
  assert.equal(card.hidden, false, 'stays open across renders');
  emitChange({ ...snap('idle'), info: null });
  assert.equal(card.hidden, true, 'no track: no equalizer box');
  emitChange(snap('paused', 2));
  assert.equal(card.hidden, false, 'back with the track');
  btn.fire('click');
  assert.equal(card.hidden, true); assert.equal(btn.attrs['aria-expanded'], 'false');
  assert.deepEqual(calls(), [], 'presentation only');
});

test('the analyzer box is separate, hidden until asked for, and showing, hiding and drawing it ask the Player for nothing', () => {
  const card = dom.el('an-card'), btn = dom.el('an-toggle');
  emitChange(snap('playing', 1));
  assert.equal(card.hidden, true, 'hidden by default');
  assert.equal(btn.textContent, 'Show analyzer');
  reset(); log.spectrumReads = 0;
  dom.rafs.splice(0).forEach((fn) => fn(1000));
  assert.equal(log.spectrumReads, 0, 'a hidden analyzer does not read the spectrum');
  btn.fire('click');
  assert.equal(card.hidden, false); assert.equal(btn.attrs['aria-expanded'], 'true'); assert.equal(btn.textContent, 'Hide analyzer');
  dom.rafs.splice(0).forEach((fn) => fn(1016));
  assert.equal(log.spectrumReads, 1, 'an open analyzer reads the spectrum once per frame');
  emitChange(snap('paused', 2));
  assert.equal(card.hidden, false, 'stays open across renders');
  emitChange({ ...snap('idle'), info: null });
  assert.equal(card.hidden, true, 'no track: no analyzer box');
  emitChange(snap('paused', 2));
  btn.fire('click');
  assert.equal(card.hidden, true); assert.equal(btn.attrs['aria-expanded'], 'false');
  assert.deepEqual(calls(), [], 'presentation only: no Player request');
});

test('volume: the slider issues one setVolume request (0..1); the display comes from the snapshot', () => {
  reset(); dom.el('volume').value = '40'; dom.el('volume').fire('input');
  assert.deepEqual(calls(), [['setVolume', 0.4]]);
  emitChange(snap('playing', 1, { volume: 0.25 }));
  assert.equal(dom.el('volume').value, '25');
  assert.equal(dom.el('volume-val').textContent, '25%');
  emitChange(snap('paused', 3));
  assert.equal(dom.el('volume').value, '100');
});

test('Play again: the ended state only relabels the button; the click is the same toggle request (the Player decides what it means)', () => {
  emitChange(snap('ended', 10));
  assert.equal(dom.el('play').attrs['aria-label'], 'Play again');
  reset(); dom.el('play').fire('click');
  assert.deepEqual(calls(), [['toggle']], 'the UI does not seek to 0 or restart by itself');
  emitChange(snap('paused', 3));
});

test('the UI never assigns, defines or deletes anything on the Player', () => {
  assert.deepEqual(log.sets, []);
});

test('the UI reads the Player only through snapshot(), info/duration guards and its public methods', () => {
  dom.rafs.splice(0).forEach((fn) => fn()); // one scrubber frame: reads the snapshot to draw
  const allowed = new Set(['snapshot', 'addEventListener', 'open', 'toggle', 'play', 'pause', 'seek', 'skip', 'setEqualizer', 'setVolume', 'spectrum', 'info', 'duration']);
  const bad = [...new Set(log.gets)].filter((p) => !allowed.has(p));
  assert.deepEqual(bad, [], 'no direct reads of state fields such as state/pos/epoch/total');
});

test('what the UI shows is a pure function of the latest snapshot (no state copy that could drift)', () => {
  const cases = [
    [snap('playing', 4.2), 'playing', 'Pause', /^Playing$/],
    [snap('paused', 65), 'paused', 'Play', /^Paused at 1:05$/],
    [snap('ended', 10), 'paused', 'Play again', /^Finished/],
    [snap('playing', 1, { concealed: 2 }), 'playing', 'Pause', /2 damaged frames skipped/],
  ];
  for (const [s, dataState, label, status] of cases) {
    emitChange(s);
    assert.equal(dom.el('play').dataset.state, dataState);
    assert.equal(dom.el('play').attrs['aria-label'], label);
    assert.match(dom.el('status').textContent, status);
    assert.equal(document.body.dataset.state, s.state);
  }
  // an error snapshot shows the banner; clearing it is the Player's doing (the next snapshot has no error)
  emitChange(snap('playing', 2, { error: { fileName: 'bad.mp3', message: 'not audio', code: 'not-mp3' } }));
  assert.equal(dom.el('error').hidden, false);
  assert.match(dom.el('error-text').textContent, /bad\.mp3: not audio/);
  emitChange(snap('playing', 2));
  assert.equal(dom.el('error').hidden, true, 'cleared by the Player, not by the UI');
  // the same snapshot always gives the same DOM, whatever was rendered in between
  emitChange(snap('paused', 7)); const a = dom.el('status').textContent;
  emitChange(snap('playing', 7)); emitChange(snap('paused', 7));
  assert.equal(dom.el('status').textContent, a);
});

test('static guard: app.js assigns nothing on the player and its only module-level mutable variables are presentation state', () => {
  assert.doesNotMatch(appSource, /(?<![.\w])player\.[A-Za-z_]+\s*(=(?!=)|\+=|-=|\+\+|--)/, 'no assignment to a player property (els.player is a DOM element, not the Player)');
  assert.match(appSource, /const player = new Player\(\)/, 'the player reference is a const');
  assert.doesNotMatch(appSource, /(?<!const\s+)(?<![.\w])player\s*=(?![=>])/, 'the player reference is never reassigned');
  const lets = [...appSource.matchAll(/^let\s+(\w+)/gm)].map((m) => m[1]).sort();
  assert.deepEqual(lets, ['dragDepth', 'dragTime', 'dragging', 'lastTrackKey', 'waveformDirty'], 'pointer-drag, redraw and text-refresh bookkeeping only');
  for (const name of lets) assert.doesNotMatch(name, /state|pos|epoch|info|playing|paused/i);
});
