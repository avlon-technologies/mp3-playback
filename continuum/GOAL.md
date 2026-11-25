# Goal - mp3-playback

The user opens a local MP3 file, hears it play, pauses, resumes where they left off, and seeks. The MP3 decoder and playback engine are built from scratch; the platform supplies only file access, UI and PCM output (VISION.md, accepted outcome and hard constraints, revision b149118). The Developer chose and owns the implementation; this record and `model/mp3-plackback.adl` describe the architecture that was observed to emerge, kept apart from what is only intended.

Status: no adopted package (`continuum status`: no checkpoint). Everything below is observed or proposed, not adopted. Implementation evidence basis: commits dcc9c29 (decoder core), 7727b1c (playback engine), 284a2d9 (first working slice), 2e9381b (overview worker, design pass), 1385475 and 9bd1856 (final scan fix and tests). Model covering them: 7ce65f7; evidence map 5d50d86; final baseline c80076d.

## Decisions

All five are PROPOSED in the Host decision space (`continuum decision list`); acceptance belongs to the human. Each rejected alternative is recorded in the decision itself, with amendments (ADR-002, ADR-004, ADR-005) citing the commit or measurement that caused them.

| ADR | Decision | Evidence | Status |
|---|---|---|---|
| ADR-001 | Browser JavaScript; platform only for file access, UI, Worker and PCM output; one decoder source runs in Node (reference compare) and in a Worker (playback); no platform or third-party decoder on the shipped path | commit 7727b1c body; web/decoder-worker.js; test/from-scratch.test.mjs | proposed |
| ADR-002 | Player (main thread) owns transport state, track and epoch; the audio worklet owns the heard position (consumed samples); Player mirrors it from reports; UI holds none. Measured: audible endpoint lags the counter by about 90 ms on one Windows endpoint | web/player.js, web/pcm-worklet.js, docs/VERIFICATION.md section 2, test/ui-single-writer.test.mjs | proposed |
| ADR-003 | Pull-driven decode in a Worker, 12-frame reads, about 1.5 s read-ahead, one request in flight; PCM crosses worker to main to worklet as transferred Float32 chunks; pause = 5 ms fade, queue retained; epoch fences stale chunks | web/player.js, web/pcm-worklet.js, test/engine.test.mjs, test/worklet.test.mjs | proposed |
| ADR-004 | Seek by in-memory frame index (not the Xing TOC); rewind at least 3 frames and 1022 bytes of main data, reset reservoir, overlap and synthesis state, discard warm-up, drop leading samples; Player flushes the output by epoch. Sample-exact against continuous decode | src/decoder/mp3file.js, header.js, decoder.js; test/decoder.test.mjs | proposed |
| ADR-005 | Failed open never disturbs the current track; bad frames concealed with silence; lost bytes keep the timeline through silent placeholder frames; typed errors (not-mp3, unsupported, empty); Layer I/II reported unsupported | web/player.js open(), header.js, decoder.js; engine and decoder tests; journey | proposed |

## Invariants carried by the model

- The shipped path decodes itself (requirement `ShippedPathDecodesItself`). `test/from-scratch.test.mjs` scans web/, src/ and server.mjs for platform and third-party decoders and bare-module imports. It is a static text and import check, not a runtime proof.
- Decoder correctness is reported per file against a stated, Developer-justified threshold (max abs error at most 2^-14 and SNR at least 90 dB); ISO 11172-4 full accuracy is a stretch goal, not an invariant (VISION revision b149118). Developer-reported: 38 files, all within the threshold and within the ISO bounds against ffmpeg (docs/VERIFICATION.md); the committed fixture test repeats the comparison on six files from stored metrics.

## Discrepancies and open questions

| Item | Intended or accepted | Observed | Status |
|---|---|---|---|
| Displayed vs audible position | within a stated tolerance | counter leads the audible endpoint by about 90 ms (one Windows endpoint, Developer-measured); stated tolerance 150 ms | resolved by measurement; not rerun by the Architect |
| Second file during playback | first stops, second becomes current | first keeps playing until the second has opened successfully, then output is paused and flushed (no mixing, tested) | accepted difference in timing; calling session to confirm |
| Recovery cases | non-MP3, corrupt, second file behave as described | covered by node tests (stubs) and the Playwright journey (real Chrome) | resolved; Developer-reported journey, Architect ran node tests |
| Real browser evidence | Claude in Chrome journey | extension not connected; Playwright with system Chrome substituted | labelled substitute |
| Nobody listened | audible output | tap and WASAPI loopback evidence only | stated limitation |
| Decoder known gaps | none claimed | MPEG-2 LSF intensity stereo differs from the ISO vector PCM while matching ffmpeg; MPEG-1 intensity stereo untested; streams starting mid-reservoir conceal the first frames (docs/VERIFICATION.md section 6) | Developer's limitation, not modelled |
| Conformance | CONFORMS | CONFORMS at c80076d (check, report PASS, signed attestation) | resolved |

## Evidence and conformance (Architect-run unless stated)

- `node --test "test/**/*.test.mjs"`: 60 tests, 60 pass, 0 skipped (inside the conformance check at c80076d; 58 of 58 when I ran it alone at 9bd1856).
- `continuum conformance check --commit c80076d`: CONFORMS (exit 0), 60 tests and 5 acceptance scenarios passed, 17 of 17 requirements and rules at L1, claim seek-warmup at L2. `--static-only`: CONFORMS.
- `continuum conformance report --baseline c80076d --commit c80076d`: RESULT PASS (exit 0), 17 established; claim seek-warmup MATCH at L2 with its deliberate fault detected. L3 is not reached because the required boundary-shift fault is not declared.
- `continuum compile --attest-conformance --commit c80076d`: Host-signed attestation 5a21335f6083, CONFORMS. Files: `continuum/conformance/final-c80076d/`.
- The tested implementation code is the Developer's d372f5b (empty diff over code paths to c80076d).
- Finding made by the evidence work: writing the scenario `seek-lands-and-keeps-mode` exposed a real defect against the rule TransportModeSemantics ("paused stays paused and silent"): a seek issued during the 5 ms pause fade played about 5 ms of new audio and moved the position. The Developer fixed it in 3f4f70b with a worklet test and re-ran the journey (33 of 33). The model did not change; the implementation was brought to it.
- Limits: scenarios and engine tests drive stub platform globals, not a real browser or audio device; the adapter and verifier are implementation code and "a binding that asserts nothing passes". The seek-warmup claim covers only the decoder's seek; its scope is the one path `Mp3Reader.seek` (constructor and read() only initialise or consume the state).

## Verification classification

- Decoder vs reference decoder: verifiable (tools/compare.mjs, test/reference.test.mjs).
- Audible output: indirectly testable (output tap, WASAPI loopback, Developer-reported).
- Pause, resume, seek, end, second file, recovery: verifiable by node tests with stub platform globals and by the Playwright journey.
- Fitness of the browser/JS choice, decoder speed on large files, listening quality: human judgment; decode speed was Developer-measured at more than 100 times real time in Node.

The Goal explains intent. The semantic ADL defines architectural meaning. If they conflict, the semantic model governs.
