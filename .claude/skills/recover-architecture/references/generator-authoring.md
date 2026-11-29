# Recover architecture: generator-based authoring

Part of the `recover-architecture` skill ([index](../SKILL.md)), §4. **Read
before authoring the recovered model.**

Use a declarative working inventory/spec and a small local emitter to produce
ADL, manifest and a citation plan together. Any language will do. The
generator is not an architecture inference engine. It must not replace
Continuum lifecycle tools, compiler, evidence scaffold or verifier.

- Inventory elements, supported typed relationships, behavioral rules and gaps
  first. Preserve rationale and cross-cutting behavior from worker reports.
- Keep a run-local id map from stable inventory keys to tool-minted ids. Reuse
  prior identities only under the skill's §3; names are lookup keys, not
  identity proof. Request ids in supported batch sizes; do not mint on every
  regeneration.
- Emit deterministically in containment order. Pin manifest version to the
  snapshot commit. Validate reference resolution using authoritative language
  semantics; test unfamiliar constructs in a scratch package with the compiler.
  Never substitute a different semantic construct merely to make parsing pass.
- Every citation plan entry carries exact snapshot, path, range and a concrete
  anchor token or text established by reading. Fail generation on missing or
  ambiguous anchors, invalid ranges or unresolved targets. Anchors prevent
  some drift but do not prove semantic support. Populate only the lifecycle's
  evidence scaffold and mark citations derived.
- Repair the smallest affected inventory/spec entries and regenerate; do not
  patch generated output by hand. Compile and inspect each increment.
  Preserve the generator and id map as run-local reproducibility material.
  If generation is blocked, report the deviation rather than conceal it.
