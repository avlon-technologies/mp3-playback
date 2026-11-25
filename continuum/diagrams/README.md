# Diagrams

Drawn with Continuum Diagram from the compiled model, pinned as snapshot `snp_9741c6b312380f25bffc02cffda46f2d`, attestation `sha256:940a5e3fc2b986ab6bc6ff016940f6e1e2329c930db59ee45847c69d587027bb` (model commit 188eb53). Later model commits (7ce65f7) only add a test element and do not change any element drawn here. Every picture is labelled with its `delivery.kind`; visual acceptance belongs to a person, not to the server.

| File | View | Audience | Question | Label | Run |
|---|---|---|---|---|---|
| `01-structure.png`, `01-structure.svg` | Structure, C2 style | engineering leads, product owner | what are the runtime pieces, who owns which state, what crosses each boundary, where do the platform and the test-only reference decoder sit | verified-editable, mechanical checks passed, communication evaluation NOT YET (0.69 against a 0.75 threshold, no misleading answers) | 907bb23b-18e2-4ecb-b11c-a1207a286091 |
| `02-behavior.png`, `02-behavior.svg` | Behaviour of open, play, pause, resume, seek, end, second and bad file | same | how pause, resume, seek, end of track and recovery are meant to behave | verified-editable, mechanical checks passed, communication exam 1.0 with no misleading answers (summary-answers-the-question scored 1 of 2, so the tool says NOT YET) | b7558561-4bf9-4faf-ba3f-724d6c0f121b |

## Review notes (Architect, from the rendered images)

- Structure: 25 declared, 1 inferred (the arrow from the comparison test to the reference decoder, from the test's description), 2 speculative, 0 misgraded; no unsupported assertions of notation. The two speculative marks are the return arrows from the decoder and the overview worker to the Player. The model does declare those results (the operations `ReadChunk` and `ComputeOverview` have `out =` types) but not as a relationship, so the composer draws them dotted and the legend says "proposed, not in the model". Read dotted as "the operation's declared result", not as a proposal. A revise to restate this failed at the server ("The stage failed without reporting a reason"), so the picture stands as rendered.
- Structure limitations: the read-ahead bound (about 1.5 s, one request in flight) and the overview worker's private copy of the bytes are in the model and in the behaviour picture but are not shown here; long dependency arrows wrap around groups.
- Behaviour: 14 declared, 1 inferred, 0 speculative. It shows the Player, decoder Worker and worklet exchanges, pull-driven read-ahead, retained queue on pause, seek warm-up and epoch flush, seek keeping its mode, end of track, success-only replacement on open and the undisturbed track on a bad file. It is a behavioural contract view, not a sequence: the model has no workflow, so message order is not asserted.
- Nothing here shows measured behaviour; measurements are in `docs/VERIFICATION.md`.

Earlier interim renders at attestation `e7d7cae1` (before the transport-mode rule and test links) were superseded and are not kept.
