# Continuum Diagram — composing the request and grading what it shows

Reference for the `continuum-diagram` skill. Load it before writing the question for a `diagram_request` or the notes for a `diagram_revise`, when the person names a notation (C1/C2/C3, ERD, use-case, sequence), and whenever the picture would show something the pinned model does not declare.

## Authority and intent

In a `continuum-diagram` checkout, its repository-root `VISION.md` states **why** Continuum Diagram exists; this skill tells an external agent **how** to use it. In any other repository a `VISION.md` is that project's own and says nothing about Diagram. The vision is not an MCP schema. Query the connected server's current tool descriptions for exact argument names and supported operations.

**The core capability is narrative composition.** Given an architecture question, audience, and grounded Continuum knowledge, the AI composer determines the story and visual hierarchy, then **authors the instructions for the imaging model**. The image model creates a visual proposal; reconstruction produces editable SVG; verification checks that the communicated meaning remains grounded. Do not bypass this process simply because the user requested a C1, C2, or C3 diagram.

> Continuum determines what is known. The composer determines what the diagram should say and how to tell that story. The imaging model determines the visual realization. Verification ensures the result remains grounded.

Continuum owns ADL/BDL semantics, technology bindings, architectural evidence, and future intent-versus-implementation reconciliation. Continuum Diagram owns visual narrative and communication. Do not invent repository-analysis or reconciliation findings inside Diagram. Consume them from Continuum when such evidence is actually available.

**Minimize friction without weakening truth.** Ask only for blocking missing inputs; infer a sensible audience from context. Pin the existing model, then compose. Do not front-load optional code inspection, conformance checks, formal transition proofs, or approval ceremonies. If the server cannot perform a requested action, state the actual limitation; do not invent a model-first requirement or silently hand-draw a substitute.

## Two deliveries, inferred from what the person said

**Exploratory is the default.** "Show me how this works", "what use cases should this support", "help me see where X
fits": call `diagram_request` with the person's own words. It composes, generates the image and returns it at once as
a **provisional image proposal**. Show it, say it is a proposal, and give the grade breakdown (`confidence`). Do not
wait for, or imply, verification.

**Polished is for a finished deliverable.** "A polished diagram", "presentation quality", "the verified, editable
version": the same `diagram_request` continues into reconstruction and verification because the composer reads the
request that way. Do not pick a mode for the person; pass `rendering` only when they explicitly asked to override, and
pass `context` when the conversation changes what the request means.

**Grounding is not a mode.** "As it exists today" is answered from established architecture; "what should it
support" is answered as a proposal, with the model as grounding and not as a limit. Both are read from the question
and reported in `intent`. Never restate a speculative box as architecture, under either delivery.

| The person says | You call |
|---|---|
| a new question | `diagram_request` |
| "make X more prominent", "simplify", "focus on …", "show more of …" | `diagram_revise` with their words as `notes` |
| "I like this, give me the polished / verified / editable version" | `diagram_render` on the same run (it reuses the proposal) |
| concrete drawn defects in an editable SVG | `diagram_correct` (one pass) |
| a call timed out before you saw a `runId`, or "the previous diagram" and its id is lost | `diagram_runs`, then `diagram_status` |
| the model changed | pin it again (`pinning-models.md`), then a new `diagram_request` |

**Say what the result is**, from `delivery.kind`: a provisional proposal, a verified editable SVG, an SVG whose
verification failed, or a failed verification with the proposal preserved. Never call a proposal verified, and never
report a failed stage as success. Visual acceptance is the person's in every case.

## One operation, and the diagram type goes in the question

**`diagram_request` is the only operation that decides what a diagram says.** Send a pinned model (`snapshotId` or `modelId`), one meaningful question and an audience, and optionally `presentation`. There is no diagram-type or view-selection input: the server refuses an input it no longer accepts by name (`input-removed`, see MIGRATION.md). Use only the operations and parameters the connected server actually advertises.

| User intent | How to ask |
|---|---|
| “Explain this system”, “draw the architecture” | `diagram_request` with the question as the user means it |
| “Show a C1/C2/C3”, “an ERD”, “a use-case diagram”, “a sequence of …” | `diagram_request`, with the convention named **in the question** (“As a C2 container diagram: …”) |
| “An exact, mechanical listing of what the model declares” | Not a diagram operation. Say so plainly; offer a composed diagram (graded, with its evidence), or Continuum's own `continuum_query` / `continuum_text_projection` (CLI: `continuum compile <manifest> --query …`) for an exact model listing. Never present a composed diagram as a mechanical listing. |
| “Draw exactly these elements and this workflow” | Name the elements and the workflow in the question, then check the brief and the verification report for what was drawn and how it is graded. |

Examples of intent (illustrative):

```js
diagram_request({ snapshotId: "...", question: "As a C3 component diagram: how do the components inside DecisionService collaborate to finalize a revision?", audience: "Software architects" })
diagram_request({ snapshotId: "...", question: "Draw a conceptual architecture proposal for Mobile Proxy: how would a developer diagnose, experiment, verify and restore?", audience: "Product owner and engineers" })
```

**Every notation makes claims of its own.** Keys, cardinalities and multiplicities; a deployment, container or runtime boundary; a numbered order. The composer is told to draw those only where the model declares them, and the verifier lists any that slip through under `UNSUPPORTED ASSERTIONS` in `verification-reconstructed-vN.md`. Report that line to the person beside semantic fidelity.

**C4 conventions matter.** C1 describes a system in context and its external relationships; C2 describes containers and their responsibilities; C3 describes components within a chosen container and their collaboration. Do not relabel domains as deployable containers, components as systems, or logical stores as separate physical databases. Where the model lacks the requested altitude or container boundary, communicate the limitation rather than fabricate a standard-looking diagram.

## Ask a question and establish the narrative

Write the question in a form the intended audience can answer by looking at the picture:

- Good: “Which actors and external systems interact with DecisionForge, and for what purposes?”
- Good: “Within the order-processing container, which components coordinate checkout and stock changes?”
- Good: “How does the review workflow branch, wait for human input, and rejoin?”
- Weak: “DecisionForge C3” (names a subject/viewpoint but not a communication goal).

Keep the audience concrete: “engineering leads new to the system”, “architects assessing ownership”, or “product stakeholders”. Use `presentation` **only when the actual tool supports it** to express how the diagram should read (reading order, visual emphasis, distinctions). Presentation text cannot create architectural facts.

Narrative composition should establish:

- The central architectural message and what a reader should learn.
- The relevant entities, roles, relationships, flows, and constraints.
- Viewpoint-consistent abstraction and boundaries.
- Grouping, reading order, emphasis, and what may be summarized.
- Mandatory semantics, important unknowns, and evidence classifications.
- Concrete instructions for image generation, preserving meaningful visual freedom.

Do not prescribe every box and arrow before allowing the composer to reason.

## Completeness without changing authority

**Grade; do not refuse.** The pinned ADL/BDL establishes what is declared, not the maximum content a useful picture may communicate. A model omission is not by itself a reason to refuse a diagram, leave a key connection disconnected, ask the user to edit ADL, or switch to an unrelated drawing tool.

For ordinary `diagram_request` composition, consider relationships and supporting concepts implied by the user's question, element descriptions, and the model's context. Include defensible inferred relationships that make the requested architectural story coherent, grading them **inferred** (dashed) with explicit supporting reasoning. Where the user deliberately asks to explore a hypothesis or future architecture, grade unsupported proposals **speculative** (dotted and marked), not declared. Keep declared relationships solid. Do not invent detailed protocols, permissions, or implemented behavior that the evidence cannot support.

**Review for omissions:** for a C1 system context, if named human actors have role descriptions suggesting use of the central system but no explicit `uses` edges, consider dashed inferred actor-to-system edges instead of an unexplained disconnected actor row. This is an example, not a rule to connect every actor automatically: explain the evidence and respect contrary evidence. If a selection misses such a meaningful connection, call `diagram_revise` with explicit inference/provenance notes and render that revised selection. No ADL edit is needed or implied. Only suggest promoting inferred relationships into ADL when the user specifically requests an authoritative model change.

Keep the semantic model unchanged throughout a diagram-only request. Semantic fidelity means truthful epistemic grading and evidence, **not diagram completeness limited to declared edges**. Report genuinely unsupported claims or limits honestly without substituting a declared relationship for an inference.

## Epistemic classification is not a confidence ladder

Use the classifications described by the project's vision as **different kinds of knowledge, not an ordered ranking**:

| Classification | Meaning |
|---|---|
| **Declared** | Specified by authoritative ADL/BDL or equivalent model evidence |
| **Observed** | Directly established by identified implementation or operational evidence |
| **Inferred** | Reasoned from evidence but not directly established |
| **Speculative** | Hypothesized or proposed; not established as current fact |
| **Unknown** | Insufficient evidence to establish a claim |

A claim can have both declared and observed support. Preserve its claim, evidence references, and classifications instead of forcing it into a single confidence score. **Aligned**, **Divergent**, and **Unverified** are *reconciliation outcomes*, not additional epistemic classifications; they belong to Continuum's reasoning, not ad hoc diagram generation.

The deployed renderer may currently offer native visual treatments for only **declared**, **inferred**, and **speculative** (e.g., solid/dashed/dotted). Do not claim visual support for Observed/Unknown unless the server actually implements it. Carry unsupported distinctions in evidence and accompanying explanation. Inferential or speculative elements can complete a useful explanation **if their status is disclosed**; they must never appear as authoritative model facts. Unknowns should be acknowledged, not silently filled.

A generated proposal is not evidence that an element, dependency, deployment, or flow exists.

## What the pinned model establishes

These paragraphs also stand in `pinning-models.md`; they are repeated here because they govern every question, every set of notes and every claim about the picture, not only a non-routine pin.

**What pinning establishes.** A pinned BDL document is *compiled and pinned*, nothing more: no BDL-to-ADL realization is checked by an import. **Neither language is evidence for the other:** a business entity and a similarly named service establish nothing about whether one realizes the other, and the server downgrades any arrow that claims it. Bindings are *declared*, not corroborated, unless the snapshot says otherwise.

Record the pinned snapshot/attestation and model revision in the result. Only describe BDL, technology bindings, repository observations, or reconciliation findings as grounded if they were **actually supplied or retrieved** for this run. Vision-level future capabilities are not evidence that the current server already supports them.

For model questions, inspect the relevant Continuum content rather than inferring reality from a generated image, README, or prior diagram. The composer may use supported model retrieval operations internally; do not replace its grounded retrieval with your own invented scene facts.
