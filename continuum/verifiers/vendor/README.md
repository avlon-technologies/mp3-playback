# Vendored: the kit result writer

`result-writer.mjs` is the conformance SDK's dependency-free result writer. It is copied here byte for byte and
not edited. The claim verifiers beside this folder import it by relative path, so they write
`continuum-verification-result/0` and its `continuum-claim-observation/0` with no npm dependency and no access to
the private feed. This follows owner ruling D4 (continuum-architecture `plans/build-workflow-value/RESULTS.md`): a
small, dependency-free writer ships with the kit, and the SDK stays private.

| | |
|---|---|
| File | `result-writer.mjs` |
| sha256 | `a33dc12db3115ff094c8bbee6416e0436ec1bd30f259731261bddcd50b773ca9` |
| SDK | `@avlon/continuum-conformance` 0.3.0, as its header states |
| Built from | `continuum-conformance` `c22443d` (branch `build-workflow/rubric-4-and-kit-writer`, SDK #4, unreleased), `dist/kit/result-writer.mjs` from `npm run build` |
| Rubric it names | `continuum-claim-rubric/4` |
| Needs | Node.js 22.3 or later (`process.getBuiltinModule`) |

**Where it goes.** The SDK's `docs/kit-writer.md` says the kit copies the file in and records the version and
sha256 beside it. It names no folder inside an application, so it goes here: `continuum/verifiers/vendor/`.

**Why it is vendored by hand.** SDK 0.3.0 is not released, and no kit ships the writer yet. When a kit does, its
copy replaces this one. The sha256 above is what to compare.

**To check the copy:** `sha256sum continuum/verifiers/vendor/result-writer.mjs` must print the digest above. Do not
edit the file. A change to the result contract is made in the SDK first.
