// Acceptance adapter: binds the 21 step keys of the scenarios in continuum/acceptance/scenarios to the REAL web/player.js and the REAL
// web/pcm-worklet.js. The browser APIs are the stubs of test/helpers/env.mjs (Worker, AudioContext, AudioWorkletNode, AudioWorkletProcessor),
// the Player's output node is bridged to the real processor, and the decoder worker is a fake that serves position-encoding PCM:
// track A sample n = n/2^20, track B sample n = -(n+1)/2^20, so every observed output sample says which track and which sample it is.
//
// Every `then` step compares observed samples or state with the expectation and THROWS when they differ; none just logs.
// createFakeProvider is part of the generated contract and unused: no agent or model provider is involved.
import assert from 'node:assert/strict';
import { Player } from '../../web/player.js';
import { installPlayerEnv, openOk, renderAsync, decodeSample, ramp, fakeFile, until, INFO, SCALE } from '../../test/helpers/env.mjs';

const SR = 44100;
const TOTAL = 10 * SR;                      // each fixture track is 10 s long
const FADE = Math.ceil(0.005 * SR);         // pause/resume fade: 5 ms
const QUANTUM = 128;

async function ensure(ctx) {
  const st = ctx.state;
  if (st.player) return st;
  st.env = await installPlayerEnv({ bridge: true });
  st.player = new Player();
  st.chunks = []; st.n = 0; st.marks = []; st.workers = {}; st.pause = null; st.seeks = []; st.resume = null;
  return st;
}
const proc = (st) => st.env.contexts.at(-1).nodes.find((n) => n.name === 'pcm-player').proc;
const output = (st) => { const a = new Float32Array(st.n); let o = 0; for (const c of st.chunks) { a.set(c, o); o += c.length; } return a; };
const mark = (st, name, extra = {}) => { const m = { name, at: st.n, ...extra }; st.marks.push(m); return m; };
const lastMark = (st, name) => st.marks.filter((m) => m.name === name).at(-1);
const firstNonZero = (s, from) => { for (let i = from; i < s.length; i++) if (s[i] !== 0) return i; return -1; };

/** Run `ms` of output time: render quanta, letting the Player's decode requests be answered between quanta. */
async function run(st, ms) {
  const quanta = Math.ceil((ms * SR) / 1000 / QUANTUM);
  const p = proc(st);
  for (let q = 0; q < quanta; q++) {
    const { l } = await renderAsync(p, 1);
    st.chunks.push(l); st.n += l.length;
    // the position at the moment the pause fade has completed (5 ms after the pause)
    if (st.pause && st.pause.posAtFadeEnd === undefined && st.n >= st.pause.at + FADE + 2) st.pause.posAtFadeEnd = st.player.pos;
  }
}

/** What the output did around the last pause: index of the last sample played before it and the samples played during the fade. */
function pauseObservation(st) {
  const s = output(st); const pm = st.pause.at;
  assert.ok(pm >= 1 && s[pm - 1] !== 0, 'audio was playing when the pause was pressed');
  const before = decodeSample(s[pm - 1]);
  let fadeSamples = 0; while (pm + fadeSamples < s.length && s[pm + fadeSamples] !== 0) fadeSamples++;
  return { track: before.track, lastPlayed: before.n + fadeSamples, fadeSamples, s };
}

export function createAdapter({ createFakeProvider, env }) {
  void createFakeProvider; void env;
  return {
    beforeScenario(ctx) { ctx.state = {}; },
    afterScenario(ctx) { ctx.state = {}; },
    steps: {
      'player.open': async (ctx, args) => {
        const st = await ensure(ctx);
        const prev = st.player.state === 'idle' ? null : { epoch: st.player.epoch, worker: st.player.worker };
        const w = await openOk(st.env, st.player, { name: `${args.track}.mp3`, info: INFO({ totalSamples: TOTAL, duration: 10 }), serve: { track: args.track, total: TOTAL } });
        st.workers[args.track] = w; st.previous = prev;
        mark(st, 'open-' + args.track);
        assert.equal(st.player.state, 'playing', 'the Player auto-plays after opening');
      },

      'audio.run': async (ctx, args) => { const st = await ensure(ctx); await run(st, args.ms); },

      'player.pause': async (ctx) => { const st = await ensure(ctx); st.player.pause(); st.pause = { at: st.n }; },

      'player.resume': async (ctx) => {
        const st = await ensure(ctx);
        st.resume = { at: st.n, posAtResume: st.player.pos };
        await st.player.play();
      },

      'player.seek': async (ctx, args) => {
        const st = await ensure(ctx);
        await st.player.seek(args.seconds);
        st.seeks.push({ at: st.n, seconds: args.seconds, modeAfter: st.player.state });
      },

      'player.open-bad-file': async (ctx, args) => {
        const st = await ensure(ctx);
        assert.equal(args.kind, 'not-mp3', 'only the not-mp3 kind is defined');
        const p = st.player;
        st.beforeBad = { epoch: p.epoch, worker: p.worker, fileName: p.fileName, ctxClosed: st.env.contexts.at(-1).closed, at: st.n };
        const count = st.env.workers.length;
        const pending = p.open(fakeFile('not-audio.mp3'));
        await until(() => st.env.workers.length > count && st.env.workers.at(-1).sent.some((m) => m.type === 'open'), 'open request of the bad file');
        const w = st.env.workers.at(-1);
        w.emit({ type: 'error', id: w.of('open')[0].id, code: 'not-mp3', message: 'This file does not contain MP3 audio (no valid MPEG audio frames were found).' });
        await pending;
        st.badWorker = w;
        mark(st, 'bad-open');
      },

      'late-chunk.deliver': async (ctx, args) => {
        const st = await ensure(ctx);
        assert.ok(st.previous, 'a previous track exists');
        const stale = st.previous.epoch;
        const start = 100000;
        const c = ramp(args.track, start, 8192);
        // to the Player (as if the old decoder answered late) and straight to the output
        st.player._onWorker({ type: 'chunk', epoch: stale, start, l: c.l, r: c.r, done: false, concealed: 0 });
        const node = st.env.contexts.at(-1).nodes.find((n) => n.name === 'pcm-player');
        const d = ramp(args.track, start, 8192);
        node.port.peer({ type: 'chunk', epoch: stale, start, l: d.l, r: d.r });
        mark(st, 'late-chunk');
      },

      // ---- then steps: each compares what was observed with the expectation and throws otherwise ------------------------------------

      'output.silent-after': async (ctx, args) => {
        const st = await ensure(ctx);
        assert.ok(st.pause, 'a pause happened');
        const s = output(st);
        const from = st.pause.at + Math.ceil((args.ms * SR) / 1000) + 2;       // 5 ms fade, plus the sample that completes it
        assert.ok(s.length > from + 1000, 'enough output after the pause was observed');
        assert.ok(firstNonZero(s.subarray(0, st.pause.at), 0) >= 0, 'sound was playing before the pause');
        const bad = firstNonZero(s, from);
        assert.equal(bad, -1, `output is silent from ${args.ms} ms after the pause, but sample ${bad} (${bad - st.pause.at} samples after the pause) is ${s[bad]}`);
        // and it did fade out rather than keep playing for long
        const obs = pauseObservation(st);
        assert.ok(obs.fadeSamples <= FADE + 1, `the fade lasted ${obs.fadeSamples} samples, more than 5 ms`);
      },

      'position.held': async (ctx) => {
        const st = await ensure(ctx);
        const p = st.player;
        assert.equal(p.state, 'paused');
        assert.notEqual(st.pause.posAtFadeEnd, undefined, 'output ran long enough to complete the fade');
        assert.equal(p.pos, st.pause.posAtFadeEnd, 'position at the end of the pause equals the position when the fade completed');
        const obs = pauseObservation(st);
        assert.equal(p.pos, obs.lastPlayed + 1, 'the held position is the sample after the last one actually played');
        assert.equal(proc(st).pos, p.pos, 'output and Player agree on the position');
      },

      'queue.retained': async (ctx) => {
        const st = await ensure(ctx);
        const q = proc(st).q.filter((c) => c.i < c.n);
        const remaining = q.reduce((a, c) => a + c.n - c.i, 0);
        assert.ok(remaining > 0, 'the queue still holds audio');
        const head = decodeSample(q[0].l[q[0].i]);
        assert.equal(head.n, st.player.pos, 'the queue head is exactly the sample at the held position');
        assert.equal(head.track, 'A');
      },

      'output.continues-from-pause': async (ctx, args) => {
        const st = await ensure(ctx);
        const obs = pauseObservation(st);
        const s = output(st);
        const k = firstNonZero(s, st.resume.at);
        assert.ok(k >= 0 && k < st.resume.at + 4, 'sound returned right after resume');
        const probe = decodeSample(s[k + 300]);                  // past the 5 ms fade-in the gain is 1, so the value identifies the sample
        assert.equal(probe.track, obs.track);
        const firstAfter = probe.n - 300;
        const expected = obs.lastPlayed + 1;
        const skipped = Math.max(0, firstAfter - expected), repeated = Math.max(0, expected - firstAfter);
        assert.ok(skipped <= args.maxSkippedSamples, `${skipped} samples skipped after resume (allowed ${args.maxSkippedSamples})`);
        assert.ok(repeated <= args.maxRepeatedSamples, `${repeated} samples repeated after resume (allowed ${args.maxRepeatedSamples})`);
        for (let i = 300; i < Math.min(s.length - k, 4000); i++) assert.equal(decodeSample(s[k + i]).n, firstAfter + i, 'contiguous after resume');
      },

      'player.is-playing': async (ctx) => {
        const st = await ensure(ctx);
        assert.equal(st.player.state, 'playing');
        const before = st.player.pos;
        await run(st, 100);
        assert.ok(st.player.pos > before + 3000, `the position advanced (${before} -> ${st.player.pos})`);
        assert.equal(st.player.state, 'playing');
      },

      'output.first-sample-after-seek': async (ctx, args) => {
        const st = await ensure(ctx);
        const target = Math.round(args.seconds * SR);
        const sk = st.seeks.find((x) => x.seconds === args.seconds);
        assert.ok(sk, `a seek to ${args.seconds} s happened`);
        const s = output(st);
        const end = st.pause && st.pause.at > sk.at ? st.pause.at : s.length;
        const k = firstNonZero(s, sk.at);
        assert.ok(k >= 0 && k + 300 < end, 'audio was played after the seek');
        const first = decodeSample(s[k + 300]).n - 300;
        assert.equal(first, target, `the first sample played after the seek is sample ${first}, expected ${target}`);
        let prev = target - 1;
        for (let i = k; i < end; i++) {
          if (s[i] === 0) continue;
          const d = decodeSample(s[i]);
          assert.equal(d.track, 'A');
          assert.ok(d.n >= target, `sample ${d.n} from before the seek target was played after the seek`);
          assert.equal(d.n, prev + 1, 'contiguous from the target');
          prev = d.n;
        }
      },

      'player.mode-is': async (ctx, args) => {
        const st = await ensure(ctx);
        assert.equal(st.player.state, args.mode);
        assert.equal(st.seeks.at(-1).modeAfter, args.mode, 'the mode right after the seek was already the same');
      },

      'output.silent-since-pause': async (ctx) => {
        const st = await ensure(ctx);
        const s = output(st);
        const from = st.pause.at + FADE + 2;
        const lastSeek = st.seeks.at(-1);
        assert.ok(lastSeek.at >= st.pause.at && lastSeek.modeAfter === 'paused', 'a seek happened while paused');
        assert.ok(s.length - lastSeek.at > 0.4 * SR, 'output time passed after the paused seek');
        const bad = firstNonZero(s, from);
        assert.equal(bad, -1, `sound was produced ${bad - st.pause.at} samples after the pause (value ${s[bad]})`);
      },

      'position.is': async (ctx, args) => {
        const st = await ensure(ctx);
        const want = Math.round(args.seconds * SR);
        assert.equal(st.player.pos, want, 'position in samples (Player ' + st.player.pos + ', output ' + proc(st).pos + ')');
        assert.equal(st.player.position, want / SR, 'position in seconds is the sample divided by the sample rate');
        assert.equal(proc(st).pos, want, 'the output holds the same position');
      },

      'player.error-shown': async (ctx) => {
        const st = await ensure(ctx);
        const e = st.player.error;
        assert.ok(e, 'the Player reports an error');
        assert.equal(e.code, 'not-mp3');
        assert.equal(e.fileName, 'not-audio.mp3');
        assert.ok(typeof e.message === 'string' && e.message.length > 20 && /MP3/.test(e.message), 'a human-readable message: ' + e.message);
      },

      'player.current-track-is': async (ctx, args) => {
        const st = await ensure(ctx);
        const p = st.player;
        assert.equal(p.fileName, `${args.track}.mp3`);
        assert.equal(p.worker, st.workers[args.track], 'the decoder serving that track is the Player\'s current decoder');
        assert.equal(p.worker.terminated, false);
        if (st.beforeBad) {
          assert.equal(p.epoch, st.beforeBad.epoch, 'epoch untouched by the failed open');
          assert.equal(st.badWorker.terminated, true, 'the failed attempt was cleaned up');
          assert.equal(st.env.contexts.at(-1).closed, st.beforeBad.ctxClosed, 'output untouched');
        } else if (st.previous) {
          assert.ok(st.previous.worker.terminated, 'the previous decoder was stopped');
          assert.ok(p.epoch > st.previous.epoch, 'a new epoch was started for the new track');
        }
        // what is audible belongs to the current track
        const s = output(st);
        let i = s.length - 1; while (i > 0 && s[i] === 0) i--;
        assert.equal(decodeSample(s[i]).track, args.track, 'the most recent audible sample is of the current track');
      },

      'output.continues-from-previous': async (ctx) => {
        const st = await ensure(ctx);
        const s = output(st);
        const start = lastMark(st, 'open-A').at;
        const k = firstNonZero(s, start);
        assert.ok(k >= 0 && s.length - k > 0.8 * SR, 'track A played across the failed open');
        const bad = lastMark(st, 'bad-open');
        assert.ok(bad.at > k, 'the failed open happened while A was playing');
        let prev = decodeSample(s[k + 300]).n - 300 - 1;
        for (let i = k + 300; i < s.length; i++) {
          const d = decodeSample(s[i]);
          assert.equal(d.track, 'A', `sample ${i} is not of track A`);
          assert.equal(d.n, decodeSample(s[k + 300]).n + (i - k - 300), `gap or restart at output sample ${i} (${i - bad.at} samples after the failed open)`);
          prev = d.n;
        }
        void prev;
      },

      'player.can-open-valid-file': async (ctx, args) => {
        const st = await ensure(ctx);
        const w = await openOk(st.env, st.player, { name: `${args.track}.mp3`, info: INFO({ totalSamples: TOTAL, duration: 10 }), serve: { track: args.track, total: TOTAL } });
        st.workers[args.track] = w;
        mark(st, 'valid-open');
        assert.equal(st.player.error, null, 'the earlier error was cleared');
        assert.equal(st.player.state, 'playing');
        await run(st, 300);
        const s = output(st);
        const k = firstNonZero(s, lastMark(st, 'valid-open').at);
        assert.ok(k >= 0, 'the new file is audible');
        const d = decodeSample(s[k + 300]);
        assert.equal(d.track, args.track);
        assert.equal(d.n - 300, 0, 'the new file plays from its first sample');
      },

      'output.only-track-after-switch': async (ctx, args) => {
        const st = await ensure(ctx);
        const s = output(st);
        const sw = lastMark(st, 'open-' + args.track);
        assert.ok(lastMark(st, 'late-chunk'), 'a late chunk of the old track was delivered');
        const k = firstNonZero(s, sw.at);
        assert.ok(k >= 0 && s.length - k > 0.8 * SR, 'the new track was audible for a second');
        // stale-epoch chunks never reach the output queue (checked on the queue itself: they would sit behind the new track's audio)
        for (const c of proc(st).q) assert.equal(decodeSample(c.l[Math.min(c.i, c.n - 1)]).track, args.track, 'a queued chunk belongs to another track: a stale-epoch chunk reached the output');
        const node = st.env.contexts.at(-1).nodes.find((n) => n.name === 'pcm-player');
        const stale = lastMark(st, 'late-chunk');
        assert.ok(stale, 'late chunk delivered');
        assert.ok(node.port.posted.filter((m) => m.type === 'chunk' && m.epoch < st.player.epoch && m.start === 100000).length === 0, 'the Player forwarded no stale-epoch chunk to the output');
        // the new track fades in over 5 ms (gain-scaled samples); past the fade every sample identifies itself exactly
        const probe = decodeSample(s[k + 300]);
        assert.equal(probe.track, args.track);
        const first = probe.n - 300;
        assert.equal(first, 0, `the new track starts at its first sample, not at sample ${first}`);
        for (let i = k; i < s.length; i++) {
          if (i < k + FADE + 2) { assert.ok(args.track === 'B' ? s[i] < 0 : s[i] >= 0, `fade-in sample ${i - sw.at} belongs to the old track`); continue; }
          const d = decodeSample(s[i]);
          assert.equal(d.track, args.track, `output sample ${i - sw.at} after the switch belongs to track ${d.track}, not ${args.track}`);
          assert.equal(d.n, first + (i - k), `track ${args.track} is contiguous from its first sample (sample ${d.n} at output sample ${i - k})`);
        }
      },
    },
  };
}
void SCALE;
