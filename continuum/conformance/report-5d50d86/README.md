# Conformance report reference

Command: `continuum conformance report --baseline 5d50d86 --commit 5d50d86 --out <dir>` (continuum-cli 0.48.3, continuum-conformance-report/0, experimental), run 2026-11-25 by the Architect.

- Baseline (architecture) 5d50d865a56a: model changeState sha256:8f7e6626f8e2..., attestation sha256:11ad4ed3c108..., 5 acceptance scenarios, derived handoff.
- Commit tested 5d50d865a56a (npm ci, then `node --test "test/**/*.test.mjs"`: 60 passed, 0 skipped; 5 scenarios passed against continuum/acceptance/adapter.mjs, 21 steps bound).
- Implementation code under test is identical to the Developer's commit d372f5b (git diff d372f5b..5d50d86 over src, web, test, tools, server.mjs, package.json, continuum/acceptance, continuum/verifiers is empty).
- RESULT: PASS (exit 0). 17 of 17 requirements and rules established by pinned passing tests. Claim attestation (informational): seek-warmup MATCH at L2, the deliberate fault was detected; L3 is not reached because the required boundary-shift fault is not declared.
- Files: report.txt (human), report.json (machine), scenario-results.json, scenarios.json, verification-results.json, junit.xml.
- Limits the tool states: the adapter's step bindings are implementation code and a binding that asserts nothing passes; scenarios drive stubs, not a real browser or audio device.
