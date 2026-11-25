# Continuum Diagram — pinning a model

Reference for the `continuum-diagram` skill. Load it when a drawing needs a model pinned and the push or import is anything but routine: no shell, a model that exists only in the conversation, a package too large for one call, a business (BDL) document or bindings, a failed push or import, a `too-many` refusal, or a question about what a pinned snapshot establishes. The availability gate in SKILL.md comes first: never pin before it has passed.

## Pin authoritative knowledge

**The model is on disk and this session can draw (the availability gate in SKILL.md)? Push it by reference — never retype it.** When you have a shell and the package is in the working tree (Claude Code, a repository with `continuum/`), and the drawing needs a pinned model, run:

```sh
continuum diagram push            # from the repository root; or name a manifest, a PACKAGE.json or a directory
```

It reads the manifest, every document it names, the BDL beside it and the binding documents (from `PACKAGE.json`, or the `*.adl-binding.json` beside the manifest) **from disk**, uploads them over Diagram's own import tools with the developer's `continuum login`, compiles the ADL locally and compares attestations, and prints a `snapshotId` plus the exact `diagram_request` to make next. **Do not read the model files into your context to import them, and do not drop the BDL or bindings to save tokens** — push carries them for free, and they are what lets the composer label technology and business meaning. Use `--dry-run` to see what would be sent, `--json` for a machine-readable result. One push serves every diagram of that model: use the `snapshotId` for each `diagram_request` until the model changes. **Pushing is safe to repeat**: Diagram keys a package by the content and role of every file (ADL, BDL, each binding), so pushing a package you already hold returns the same snapshot, uploads nothing and uses no slot. When unsure whether you still have a usable id, push again rather than keeping ids in your head. Exit 1 means the model, its BDL or its bindings did not compile on Diagram, or the attestations differ — read its diagnostics and fix the package; exit 2 means it could not run (no login: `continuum login`).

Without a shell (ChatGPT, claude.ai), or for a model that exists only in the conversation, the MCP sources remain:

1. **Server-bundled model:** inspect `diagram_models`, then use `modelId`.
2. **Your own model:** use `diagram_model_import` with a `*.adl-manifest.json` and every referenced document (and optionally `business` and `bindings`), or `diagram_model_upload_begin`, `diagram_model_upload_chunk`, `diagram_model_upload_finish` for a package too large for a single call. Use the resulting `snapshotId`.

`diagram_model_status` diagnoses imports and uploads. Imports compile the exact submitted bytes and return an attestation and digest. Compilation failure is an evidence/model problem; inspect diagnostics and fix the package, not the prompt. A repository without an ADL package is not already a compiled Continuum model; recover or author architecture through Continuum first.

**Snapshot slots.** The account holds a limited number of live snapshots (16 by default, shared by the CLI and every chat connector; each lives 24 h). Every import result reports `quota`; `continuum diagram list` (or `diagram_model_list`) shows what is held. **Release what you created when the task is finished** (`continuum diagram release <id>` / `diagram_model_release`): it is idempotent, and a diagram already accepted from the snapshot still completes. Never release a snapshot you did not create in this task unless the person asks, and do not ask the person to manage snapshot ids. If an import is refused `too-many`, the refusal lists what is held: release one you created, or say which ones are held and when the next expires. `continuum diagram push --fresh` releases the held snapshot of that exact package and re-imports it; use it only when a re-pin is actually wanted.

**The business model, when the caller has one.** `diagram_model_import` takes an optional `business` document — ONE BDL document, which is how a business model is shaped; there is no manifest around it. Pin it whenever the question is about what the business MEANS: entities and their fields, value objects, business actions, entity lifecycles and their transitions, rules, invariants, obligations. None of those is in ADL, and without a business model pinned the composer will correctly report them as not established rather than approximate them from service and message names. It is compiled by BDL's own toolchain, and an invalid business document fails the import exactly as an invalid package does. Check `languages` on the result to see what was actually pinned.

**What pinning establishes.** A pinned BDL document is *compiled and pinned*, nothing more: no BDL-to-ADL realization is checked by an import. **Neither language is evidence for the other:** a business entity and a similarly named service establish nothing about whether one realizes the other, and the server downgrades any arrow that claims it. Bindings are *declared*, not corroborated, unless the snapshot says otherwise.

Record the pinned snapshot/attestation and model revision in the result. Only describe BDL, technology bindings, repository observations, or reconciliation findings as grounded if they were **actually supplied or retrieved** for this run. Vision-level future capabilities are not evidence that the current server already supports them.

For model questions, inspect the relevant Continuum content rather than inferring reality from a generated image, README, or prior diagram. The composer may use supported model retrieval operations internally; do not replace its grounded retrieval with your own invented scene facts.
