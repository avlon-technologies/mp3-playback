---
name: continuum-diagram
description: Draw, show, improve, propose, revise and polish grounded, narrative-first architecture diagrams from Continuum models with Continuum Diagram, including speculative proposals from an existing model. Diagram requests take priority over unrelated ADL change and implementation workflows. Use when the person asks for C1/C2/C3, domain, conceptual, system integration, workflow, and other architecture explanations. There is one entry point and no diagram type input: a named view (C1/C2/C3, ERD, use-case) goes in the question. The Continuum Diagram composer authors the visual narrative and imaging instructions; the image pipeline reconstructs and verifies an editable diagram. Always review the narrative, the actual rendered image, semantic fidelity, and communication quality before claiming acceptance.
---

# Continuum Diagram — Agent Skill

**Load the `continuum` skill first when it is installed.** It carries the evidence discipline this workflow relies on.

> Owned by `continuum-diagram`; checked against `contract/skill-contract.json`; distributed unchanged by the Continuum Project Kit.

Do not bypass narrative composition simply because the user requested a C1, C2, or C3 diagram. Query the connected server's current tool descriptions for exact argument names and supported operations.

## References

| Load | When |
|---|---|
| `references/composition-and-grading.md` | Before writing a `diagram_request` question or `diagram_revise` notes; when a notation is named; when the picture would show something the model does not declare. |
| `references/pinning-models.md` | When pinning is not routine: no shell, a BDL document or bindings, a large package, a failed push or import, a `too-many` refusal, or what a snapshot establishes. |
| `references/run-status-and-failures.md` | When a mutating call returns `phase: "running"`, times out, loses its `runId` or reports a failure. |
| `references/review-and-acceptance.md` | Before reviewing a composition, around a `diagram_render`, before answering a defect, and before reporting a diagram complete. |
| `references/local-execution.md` | Only when the MCP server is unavailable and a `continuum-diagram` checkout is present. |

## 0. Diagram-first routing

**A diagram is the deliverable, not the last step of an agent-selected process.** For requests to draw, show, revise, improve, propose or polish an architectural diagram, use Continuum Diagram first against the existing compiled model. The user's requested output determines routing; do not load `change-architecture` or `implement-against-architecture` merely because the diagram depicts improvements. A proposed diagram does **not** require an ADL or BDL change, and verification of a visual proposal is not architectural approval. Route adoption or implementation through the governed workflow only when it is separately requested ("now adopt that proposal in ADL" → `change-architecture`, obeying its approval boundary).

**Establish that a drawing can happen, read-only, before anything that changes state.** When Continuum Diagram is requested, first confirm that this session can draw. Either the `diagram_request` tool is connected (it is among your tools, or a tool search finds it), or a `continuum-diagram` checkout is present for the local flow (`references/local-execution.md`). Use read-only discovery only. Never run `continuum diagram push`, an import or an upload as an availability probe. `continuum diagram list` and the CLI help show what the account holds, not whether this session can draw.

- **Unavailable:** say plainly that Continuum Diagram is not connected in this session and what would connect it (the Continuum Diagram MCP server in this client, or `continuum install --diagram <url>`), then stop. Do not push or import: a pinned snapshot that nothing can draw from only holds one of the account's slots for 24 hours. When Continuum Diagram was asked for by name, do not substitute Mermaid, hand-drawn SVG or another renderer. Offer one only as an alternative the person may choose.
- **Available:** continue with §2. Pin a model only when the requested drawing needs one, meaning there is no usable `snapshotId` or bundled `modelId`; the request to draw is what authorises that pin. Pinning for a drawing is not persisting or publishing. Keeping a snapshot past the task, re-pinning with `--fresh`, and releasing a snapshot you did not create each still need the person's explicit request.

**Minimize friction without weakening truth.** Ask only for blocking missing inputs; infer a sensible audience from context. Do not front-load optional code inspection, conformance checks, formal transition proofs, or approval ceremonies. If the server cannot perform a requested action, state the actual limitation; do not invent a model-first requirement or silently hand-draw a substitute.

## 1. One operation, two deliveries

**`diagram_request` is the only operation that decides what a diagram says.** Send a pinned model (`snapshotId` or `modelId`), one meaningful question and an audience, and optionally `presentation`. There is no diagram-type or view-selection input: a convention (C1/C2/C3, ERD, use-case, sequence) is named **in the question** ("As a C2 container diagram: …"). An exact, mechanical listing of what the model declares is not a diagram operation: say so, and offer a composed diagram or Continuum's own `continuum_query` / `continuum_text_projection` (CLI: `continuum compile <manifest> --query …`). Never present a composed diagram as a mechanical listing.

**Exploratory is the default.** Call `diagram_request` with the person's own words. It returns the image at once as a **provisional image proposal**. Show it, say it is a proposal, and give the grade breakdown (`confidence`). Do not wait for, or imply, verification.

**Polished is for a finished deliverable**: the same `diagram_request` continues into reconstruction and verification because the composer reads the request that way. Do not pick a mode for the person; pass `rendering` only when they explicitly asked to override, and pass `context` when the conversation changes what the request means.

**Grounding is not a mode.** "As it exists today" is answered from established architecture; "what should it support" is answered as a proposal, with the model as grounding and not as a limit. Never restate a speculative box as architecture, under either delivery.

**Grade; do not refuse.** A model omission is not by itself a reason to refuse a diagram, leave a key connection disconnected, ask the user to edit ADL, or switch to an unrelated drawing tool. Declared stays solid, **inferred** is dashed with its reasoning, **speculative** is dotted and marked. Keep the semantic model unchanged throughout a diagram-only request. A generated proposal is not evidence that anything exists.

| The person says | You call |
|---|---|
| a new question | `diagram_request` |
| "make X more prominent", "simplify", "focus on …", "show more of …" | `diagram_revise` with their words as `notes` |
| "I like this, give me the polished / verified / editable version" | `diagram_render` on the same run (it reuses the proposal) |
| concrete drawn defects in an editable SVG | `diagram_correct` (one pass) |
| a call timed out before you saw a `runId`, or "the previous diagram" and its id is lost | `diagram_runs`, then `diagram_status` |
| the model changed | pin it again (§2), then a new `diagram_request` |

**Say what the result is**, from `delivery.kind`: a provisional proposal, a verified editable SVG, an SVG whose verification failed, or a failed verification with the proposal preserved. Never call a proposal verified, and never report a failed stage as success. Visual acceptance is the person's in every case.

## 2. Pin authoritative knowledge

**The model is on disk and this session can draw (§0)? Push it by reference — never retype it.** With a shell and the package in the working tree, when the drawing needs a pinned model, run:

```sh
continuum diagram push            # from the repository root; or name a manifest, a PACKAGE.json or a directory
```

It prints a `snapshotId` plus the exact `diagram_request` to make next; use that id for every diagram of the model until the model changes. **Do not read the model files into your context to import them, and do not drop the BDL or bindings to save tokens.** Pushing is safe to repeat. No login: `continuum login`.

Without a shell, or for a model that exists only in the conversation: a server-bundled model (`diagram_models`, then `modelId`), or `diagram_model_import` with a `*.adl-manifest.json` and every referenced document (`diagram_model_upload_begin` and its chunk and finish tools for a package too large for one call). `diagram_model_status` diagnoses imports.

**Release what you created when the task is finished** (`continuum diagram release <id>` / `diagram_model_release`). Never release a snapshot you did not create in this task unless the person asks, and do not ask the person to manage snapshot ids. Only describe BDL, bindings, observations or reconciliation findings as grounded if they were **actually supplied or retrieved** for this run. Do not invent repository-analysis or reconciliation findings inside Diagram.

## 3. Every mutating call is paid

`diagram_request`, `diagram_revise`, `diagram_render` and `diagram_correct` spend real model calls. A first image usually outlasts the wait window; the call then returns `{runId, phase: "running"}` and the work **continues regardless**:

- Call `diagram_status({runId})`; poll only while `phase` is `queued` or `running`.
- **Never reissue the mutating call.** A call that timed out on your side has not failed on the server; `diagram_runs` recovers it.
- Send a `requestKey` with every `diagram_request` — a fresh id per request the person makes — and reuse it only to retry that same request.
- Read a failure from `diagram_status` (`failure.stage`, `failure.reason`); say what those report and stop there; do not supply an explanation it does not contain.

## 4. Render, inspect, correct

Call `diagram_render({runId})` only for the polished, verified, editable version: when the composer read the request that way, or when the person asks for it after seeing a proposal. Read `references/review-and-acceptance.md` before reviewing or inspecting. Review the composition first; never render an unreviewed narrative and then hide omissions with SVG edits.

Inspect the **reconstructed final image**, not just the proposal or check summary; if it exceeds inline limits use `diagram_artifact` or available signed URLs (never fabricate one). Route defects to the right stage, each for a concrete defect only:

- Wrong meaning, emphasis, altitude or a missing concept → `diagram_revise`, then rerender and reinspect.
- Correct meaning but wrong placement, routing, overlaps or geometry → `diagram_correct` with precise observed defects and elements to preserve, then reinspect.
- Model or evidence contradiction → repair or clarify the grounded input through Continuum before claiming correctness.

## 5. Acceptance and delivery

**Completion contract.** A Continuum Diagram request is done only when (1) a model is pinned, (2) the request succeeded, (3) the run has a picture, (4) you read its `delivery.kind` and label, and (5) the person can see it. Each response carries a `deliver` block saying what is still owed — read it. A run ID, a committed file, an ADL change or a compile is not completion. If a stage fails, report the stage and the reported reason and stop; never substitute Mermaid or another renderer without the person's permission. Never say "shown above" when the client has not displayed the image.

Before reporting completion, read `references/review-and-acceptance.md` and state independently: grounding / semantic checks, narrative fulfilment, human-facing visual acceptance, and limitations. If you cannot inspect the image, label it **unreviewed**, not accepted. If checks fail, label the preview **unverified**. A completed job is not passing checks, and passing checks are not visual acceptance.
