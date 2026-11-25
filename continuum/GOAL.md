# Goal - mp3-playback

The user opens a local MP3 file, hears it play, pauses, resumes where they left off, and seeks. The MP3 decoder and playback engine are built from scratch; the platform supplies only file access, UI and PCM output (VISION.md, accepted outcome and hard constraints, revision b149118). The Developer chooses and owns the implementation; this record and `model/mp3-plackback.adl` describe the architecture that was observed to emerge, kept apart from what is only intended.

Status: no adopted package (`continuum status`: no checkpoint). Everything below is observed or proposed, not adopted. Implementation evidence basis: commits dcc9c29 (decoder core), 7727b1c (playback engine), 284a2d9 (first working slice).

## Decisions

All five are PROPOSED in the Host decision space (`continuum decision list`); acceptance belongs to the human. Each rejected alternative is recorded in the decision itself.

| ADR | Decision | Evidence | Status |
|---|---|---|---|
| ADR-001 | Browser JavaScript; platform only for file access, UI, Worker and PCM output; one decoder source runs in Node (reference compare) and in a Worker (playback); no platform/third-party decoder on the shipped path | commit 7727b1c body; web/decoder-worker.js | proposed |
| ADR-002 | Player (main thread) owns transport state, track and epoch; the audio worklet owns the heard position (consumed samples); Player mirrors it from reports; UI holds no state | web/player.js, web/pcm-worklet.js | proposed |
| ADR-003 | Pull-driven decode in a Worker, 12-frame reads, about 1.5 s read-ahead, one request in flight; PCM crosses worker to main to worklet as transferred Float32 chunks; pause = 5 ms fade, queue retained; epoch fences stale chunks | web/player.js, web/pcm-worklet.js | proposed |
| ADR-004 | Seek by in-memory frame index (not the Xing TOC); rewind at least 3 frames and 1022 bytes of main data, reset reservoir/overlap/synthesis state, discard warm-up, drop leading samples; Player flushes the output by epoch | src/decoder/mp3file.js, header.js, decoder.js | proposed |
| ADR-005 | Failed open never disturbs the current track; bad frames concealed with silence; typed errors (not-mp3, unsupported, empty); Layer I/II reported unsupported | web/player.js open(), header.js, decoder.js | proposed |

## Invariants carried by the model

- Shipped path decodes itself (requirement `ShippedPathDecodesItself`). At the inspected revision a text search of `web/`, `src/` and `server.mjs` found none of decodeAudioData, Audio elements, MediaSource or WebCodecs. This is a point-in-time search, not a declared verification.
- Decoder correctness is reported per file against a stated, Developer-justified threshold; ISO 11172-4 full accuracy is a stretch goal, not an invariant (VISION revision b149118).

## Discrepancies and open questions

| Item | Intended or accepted | Observed | Owner |
|---|---|---|---|
| Displayed vs audible position | Displayed position and heard audio agree within a stated tolerance (VISION transport criterion) | Position is the output-queue consumption point; output device latency is not compensated and not measured | Developer to state tolerance and measure |
| Second file during playback | First stops, second becomes current | First keeps playing until the second file has opened successfully, then output is paused and flushed (no mixing). Consistent with the recovery rule, differs in timing | Calling session to confirm acceptable |
| Recovery cases | Non-MP3, corrupt, second file, seek edge cases behave as described | Implemented per code; Developer reports them not yet verified at 284a2d9 | Developer verification; Architect NOT CHECKED |
| Seek exactness | After seek the audio corresponds to target within tolerance | Warm-up design in place; no seek-vs-sequential PCM comparison seen yet | Developer |
| Verification of requirements | Each requirement has a verifying test | Only DecoderMatchesReference is linked to a test (tools/compare.mjs); five requirements still compile with an unrealized-intent warning | Developer tests, Architect links when they exist |

## Verification classification

- Decoder vs reference decoder: verifiable (tools/compare.mjs, ffmpeg reference, test-only). Evidence so far: Developer reports about 116 dB SNR on 17 generated files (commit dcc9c29 body); not rerun by the Architect.
- Audible output: indirectly testable (output-tap capture in tools/e2e; Developer reports non-silent PCM at the destination at 284a2d9).
- Pause/resume/seek tolerance, recovery cases: verifiable by the Developer's end-to-end harness once written.
- Fitness of the browser/JS choice, decoder speed on large files: human judgment; unmeasured.

The Goal explains intent. The semantic ADL defines architectural meaning. If they conflict, the semantic model governs.
