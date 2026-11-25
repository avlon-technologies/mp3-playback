# Final conformance evidence

Architecture baseline and tested commit: c80076d (the Architect's model, evidence map, scenarios, claim declaration and the Developer's implementation). Implementation code under test equals the Developer's final code commit d372f5b: `git diff d372f5b c80076d` over src, web, test, tools, server.mjs, package.json, continuum/acceptance/adapter.mjs and continuum/verifiers is empty; later commits are documentation, README and the Architect's files under continuum/.

| Tool | Exact outcome |
|---|---|
| `continuum conformance check --commit c80076d` | CONFORMS (exit 0): every check that ran agrees with the model; 60 tests and 5 acceptance scenarios passed; 17 of 17 requirements and rules supported (L1); claim seek-warmup at L2 |
| `continuum conformance check --static-only` | CONFORMS, no undeclared dependencies |
| `continuum conformance report --baseline c80076d --commit c80076d` | RESULT PASS (exit 0): 17 established; claim seek-warmup MATCH at L2, deliberate fault seek-keeps-warmup-samples detected; L3 not reached (boundary-shift fault not declared) |
| `continuum compile --attest-conformance --commit c80076d` | Host-signed attestation 5a21335f6083... (line 2 of the package record), verdict CONFORMS, rubric v3 |

Files: report.txt, report.json, scenario-results.json, scenarios.json, verification-results.json, junit.xml (the report); assessment.txt, assessment.json, attestation.jsonl (the signed attestation). The attestation is an assessment, not a lifecycle act: no package was adopted and no decision accepted.

Limits the tool states: the adapter's step bindings and the verifier are implementation code, and a binding that asserts nothing passes; scenarios drive stubs, not a real browser or audio device (the Playwright journey and loopback evidence are in docs/VERIFICATION.md).
