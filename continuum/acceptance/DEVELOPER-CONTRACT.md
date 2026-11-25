# Developer contract: acceptance scenarios and the seek-warmup claim verification

Written by the Architect for the Developer, who owns every file named under "You write". Proposed, not adopted: no package is adopted, so
nothing here is an authoritative model change. Evidence basis: `continuum conformance check` at 1f9eae6 reported INCOMPLETE with exactly two
gaps, "scenarios: the baseline carries no acceptance scenario" and "claims: no claim verification is declared". The tool defines CONFORMS as
"every source ran, every commitment is established, every claim has a level".

## What the Architect wrote (do not edit; ask for changes)

| Path | What |
|---|---|
| `continuum/acceptance/scenarios/*.scenario.json` | five scenarios: pause-holds-position, resume-continues-from-pause, seek-lands-and-keeps-mode, failed-open-leaves-track, tracks-never-mix |
| `continuum/verification/seek-warmup.verification.json` | the claim declaration (continuum-verification/0 with a continuum-claim-spec/0 attestation) for the business rule `SeekWarmup` |
| `continuum/challenges/seek-keeps-warmup-samples.patch` | the deliberate fault (sha256 recorded in the declaration), applied by the CLI to a scratch copy only |

## You write (exact paths)

1. `continuum/acceptance/adapter.mjs` binds the 21 step keys below.
2. `continuum/verifiers/seek-warmup.mjs` is the claim verifier.
3. `package.json`: a devDependency `@avlon/continuum-conformance` ONLY if you use the SDK (see Verifier). The CLI runs `npm ci` from a clean checkout, so the Avlon feed scope must resolve there. If that cannot work, write the verifier by hand without the SDK; the result document is validated by `continuum-conformance check-result` either way.

## Adapter contract (from the generated runner)

```js
export function createAdapter({ createFakeProvider, env }) {
  return { steps: { /* one async function per step key */ }, beforeScenario(ctx) { ctx.state = {}; }, afterScenario(ctx) {} };
}
// a step: async (ctx, args, step) => { ...throw to fail... }     ctx = { scenario, provider, state, assert, env, log }
```

The assessor runs scenarios at the repository root against `continuum/acceptance/adapter.mjs` at the assessed commit. No agent or model provider is involved; ignore `createFakeProvider`. Bind to the real `web/player.js` and `web/pcm-worklet.js` with the stub globals of `test/helpers/env.mjs`, bridging the Player's output node to the real processor with position-encoding PCM (track A sample n = n/2^20, track B sample n = -(n+1)/2^20), as the engine tests do. A step must throw when its observation is wrong; a step that asserts nothing passes, so each `then` must compare observed samples or state.

### Step semantics (what each key must observe)

| step | args | meaning |
|---|---|---|
| `player.open` | track | open fixture track A or B through the Player; the Player auto-plays (TransportModeSemantics) |
| `audio.run` | ms | drive the worklet process() for ms of output time, feeding decode chunks as the Player requests them |
| `player.pause` / `player.resume` | none | Player.pause() / Player.play() (resume at the queue head) |
| `player.seek` | seconds | Player.seek(seconds) in the current mode |
| `player.open-bad-file` | kind (`not-mp3`) | open non-MP3 bytes; the failed open must leave the current track alone |
| `late-chunk.deliver` | track | post a chunk stamped with the previous epoch from the old decoder to the Player and worklet |
| `output.silent-after` | ms | after the last pause, every output sample from `ms` onward is 0 (the fade takes at most 5 ms) |
| `position.held` | none | the Player position at the end of the pause equals the one when the pause fade completed |
| `queue.retained` | none | the worklet queue still holds the samples after the held position |
| `output.continues-from-pause` | maxSkippedSamples, maxRepeatedSamples | first sample after resume is the one after the last sample played before the pause; none skipped or repeated |
| `player.is-playing` | none | state is playing and the position advances |
| `output.first-sample-after-seek` | seconds | the first sample played after the seek is the sample at that second; nothing from before it is played afterwards |
| `player.mode-is` | mode | `paused` or `playing` |
| `output.silent-since-pause` | none | no non-zero sample after the pause fade, including across a seek while paused |
| `position.is` | seconds | exact position in seconds (sample divided by sample rate) |
| `player.error-shown` | none | the Player reports a typed error with a human message for the bad file |
| `player.current-track-is` | track | the current track is A or B (decoder, epoch and output untouched after a failed open) |
| `output.continues-from-previous` | none | the output kept producing track A contiguously across the failed open |
| `player.can-open-valid-file` | track | a valid file opens and plays after the failure |
| `output.only-track-after-switch` | track | from the switch on, every played sample is of that track, contiguous from its first sample; stale-epoch chunks never reach the output |

### Scaffold generated by `continuum package adapter init` (one stub per key; replace each unimplemented())

```js
// acceptance/adapter.mjs — scaffolded by `continuum package adapter init` from the scenarios of plackback.
//
// One stub per step key. Replace each `unimplemented(…)` with a binding to YOUR implementation;
// `continuum package run` reports the first unbound step of every scenario, by name, until none is left.
//
// THE CONTRACT (acceptance/run.mjs): createAdapter({ createFakeProvider, env }) → { steps, beforeScenario?, afterScenario? }
//   a step: async (ctx, args, step) => { … throw to fail … }
//   ctx = { scenario, provider, state, assert, env, log } — ctx.state is yours, fresh for every scenario
//
// TIME MOVES. A scenario sets the clock ("it is 08:40 site time") and later moves it. Anything that is
// stamped or expires — sessions, tokens, "now" — must read `clock.now(ctx)`, never Date.now(): an
// implementation that keeps real time loses every scenario whose session outlives a clock jump.
export const clock = {
  now: (ctx) => ctx.state.now ?? new Date(),
  set: (ctx, when) => { ctx.state.now = new Date(when); return ctx.state.now; },
};

const unimplemented = (key, args) => {
  throw new Error(`unimplemented step "${key}" (args: ${Object.keys(args ?? {}).join(', ') || 'none'}) — bind it in acceptance/adapter.mjs`);
};

export function createAdapter({ createFakeProvider, env }) {
  return {
    beforeScenario(ctx) { ctx.state = {}; },
    afterScenario(ctx) {},
    steps: {
      // audio.run  phases: given, when  args: ms  used by 5 scenarios
      //   "2 seconds of output time pass"
      //   "500 ms of output are produced"
      'audio.run': async (ctx, args, step) => unimplemented('audio.run', args),
      // late-chunk.deliver  phases: when  args: track  used by 1 scenario
      //   "a late chunk of track A arrives from the old decoder"
      'late-chunk.deliver': async (ctx, args, step) => unimplemented('late-chunk.deliver', args),
      // output.continues-from-pause  phases: then  args: maxRepeatedSamples, maxSkippedSamples  used by 1 scenario
      //   "the first sample played after resume is the sample after the last one played before the pause, with none skipped or repeated"
      'output.continues-from-pause': async (ctx, args, step) => unimplemented('output.continues-from-pause', args),
      // output.continues-from-previous  phases: then  args: none  used by 1 scenario
      //   "track A kept playing without a gap or restart"
      'output.continues-from-previous': async (ctx, args, step) => unimplemented('output.continues-from-previous', args),
      // output.first-sample-after-seek  phases: then  args: seconds  used by 1 scenario
      //   "after the first seek the first sample played is the one at 2.0 s and no earlier audio is heard after it"
      'output.first-sample-after-seek': async (ctx, args, step) => unimplemented('output.first-sample-after-seek', args),
      // output.only-track-after-switch  phases: then  args: track  used by 1 scenario
      //   "from the switch point on every sample played belongs to track B, contiguously from its start"
      'output.only-track-after-switch': async (ctx, args, step) => unimplemented('output.only-track-after-switch', args),
      // output.silent-after  phases: then  args: ms  used by 1 scenario
      //   "the output is silent from 5 ms after the pause"
      'output.silent-after': async (ctx, args, step) => unimplemented('output.silent-after', args),
      // output.silent-since-pause  phases: then  args: none  used by 1 scenario
      //   "the paused seek produced no sound"
      'output.silent-since-pause': async (ctx, args, step) => unimplemented('output.silent-since-pause', args),
      // player.can-open-valid-file  phases: then  args: track  used by 1 scenario
      //   "a valid file can be opened afterwards and plays"
      'player.can-open-valid-file': async (ctx, args, step) => unimplemented('player.can-open-valid-file', args),
      // player.current-track-is  phases: then  args: track  used by 2 scenarios
      //   "track A is still the current track"
      //   "track B is the current track"
      'player.current-track-is': async (ctx, args, step) => unimplemented('player.current-track-is', args),
      // player.error-shown  phases: then  args: none  used by 1 scenario
      //   "the player reports a clear error message for that file"
      'player.error-shown': async (ctx, args, step) => unimplemented('player.error-shown', args),
      // player.is-playing  phases: then  args: none  used by 1 scenario
      //   "the player is playing and the position is advancing"
      'player.is-playing': async (ctx, args, step) => unimplemented('player.is-playing', args),
      // player.mode-is  phases: then  args: mode  used by 1 scenario
      //   "after the second seek the player is still paused"
      'player.mode-is': async (ctx, args, step) => unimplemented('player.mode-is', args),
      // player.open  phases: given, when  args: track  used by 5 scenarios
      //   "the user opens track B while A is playing"
      //   "track A is open and playing"
      'player.open': async (ctx, args, step) => unimplemented('player.open', args),
      // player.open-bad-file  phases: when  args: kind  used by 1 scenario
      //   "the user opens a file that is not an MP3"
      'player.open-bad-file': async (ctx, args, step) => unimplemented('player.open-bad-file', args),
      // player.pause  phases: given, when  args: none  used by 3 scenarios
      //   "the user pauses"
      //   "the user presses pause"
      'player.pause': async (ctx, args, step) => unimplemented('player.pause', args),
      // player.resume  phases: when  args: none  used by 1 scenario
      //   "the user presses play"
      'player.resume': async (ctx, args, step) => unimplemented('player.resume', args),
      // player.seek  phases: when  args: seconds  used by 1 scenario
      //   "the user seeks to 2.0 s while playing"
      //   "the user seeks to 3.0 s while paused"
      'player.seek': async (ctx, args, step) => unimplemented('player.seek', args),
      // position.held  phases: then  args: none  used by 1 scenario
      //   "the position is exactly the same at the end of the pause as when it started"
      'position.held': async (ctx, args, step) => unimplemented('position.held', args),
      // position.is  phases: then  args: seconds  used by 1 scenario
      //   "the position is exactly 3.0 s"
      'position.is': async (ctx, args, step) => unimplemented('position.is', args),
      // queue.retained  phases: then  args: none  used by 1 scenario
      //   "the queued audio ahead of the position was not discarded"
      'queue.retained': async (ctx, args, step) => unimplemented('queue.retained', args),
    },
  };
}
```

## Verifier contract (`continuum/verifiers/seek-warmup.mjs`)

Declaration: `continuum/verification/seek-warmup.verification.json`. The CLI runs `node continuum/verifiers/seek-warmup.mjs` from a checkout of the baseline with
`--implementation <the assessed checkout> --result <file> --out <dir> --commit --tree --attestation --change-state`. With the SDK, the verifier imports it from the implementation
(`createRequire(join(implementation, 'package.json')).resolve('@avlon/continuum-conformance')`), then calls
`runVerifier({ declaration: new URL('../verification/seek-warmup.verification.json', import.meta.url), sources: [import.meta.url], modelSource: 'continuum/model/mp3-plackback.adl', async run(v) {...} })`
and records, with `v.check(id, { path, inputs }, () => observedValues)`, exactly the checks below. Load the decoder from `v.implementation` (`src/decoder/mp3file.js`), never from a relative path. Return observed VALUES, never comparisons.

| check id | path (must match the discovered scope) | return exactly these keys |
|---|---|---|
| `seek-scope` | `src/decoder/**` | `{ method, discovered: ['src/decoder/mp3file.js#Mp3Reader.seek', ...], unresolved: [] }`, found by lexing mp3file.js for methods of Mp3Reader that assign `this.next` or `this.drop` |
| `seek-start-allowed` | `src/decoder/mp3file.js#Mp3Reader.seek` | `{ startsAtTarget, matchesContinuousDecode }`: fixture `test/fixtures/fx_stereo_44k_cbr128_joint.mp3`, target = half of totalSamples; startsAtTarget = `read().start === target`; matchesContinuousDecode = max abs difference of the first 4 frames against `decodeAll` at the target is below 1e-7 |
| `seek-start-rejected` | same path | `{ warmupSamplesDelivered, deliveredStartEqualsFrameStart }`: same seek; count of delivered samples whose index precedes the target (must be 0), and whether the chunk starts at the frame start instead of the target (must be false) |
| `seek-start-boundary` | same path | `{ startsAtTarget, matchesContinuousDecode }` for the target 0 AND a target inside frame 2 (AND the booleans of both) |

Every discovered path needs its allowed, rejected and boundary case (the declaration has all three). The deliberate fault changes `src/decoder/mp3file.js` so that `Mp3Reader.seek` sets `this.drop = 0`; it must make `seek-start-allowed` observe `startsAtTarget: false`.
If the expected `reason` text in the declaration's challenge does not match what your check reports, tell the Architect the exact text and it will be corrected (the declaration is the Architect's file).

## Commands

```
node continuum/verifiers/seek-warmup.mjs --implementation .          # local preview, writes nothing
node <continuum-cli>/node_modules/@avlon/continuum-conformance/dist/cli.js check-declaration continuum/verification/seek-warmup.verification.json
continuum conformance check --worktree                              # before committing
continuum conformance check --commit HEAD                           # on the committed snapshot
continuum conformance report --baseline <rev> --commit <rev> --out <dir>
```

Run `continuum conformance check --worktree --json` and read `conclusion.because` for the exact remaining gaps.
