# Continuum Diagram — reviewing, rendering, correcting and accepting

Reference for the `continuum-diagram` skill. Load it before reviewing a composition, before and after a `diagram_render`, before a `diagram_revise` or `diagram_correct` that answers a defect, and before reporting a diagram as complete.

## Review the composition **before a polished render**

`diagram_request` produces reviewable composition artifacts. For an exploratory request the provisional image is already in the result: show it, and use this review to decide whether a `diagram_revise` is worth it. For a polished deliverable, review before reconstruction is spent. Inspect the artifacts **actually returned by the run** rather than assuming every pipeline version uses the same filenames. Established artifacts may include:

- `selection-v1/brief.md`: the narrative, intended message, and assumptions.
- `selection-v1/evidence.json`: what grounded material the composer consulted.
- `selection-v1/facts.json`: selected facts, relationships, derived routes, and omissions.
- `selection-v1/plan.json`: the composer's own checklist of what the picture must make visible; the render's check reports each item VISIBLE or not.

Check three independent questions:

1. **Narrative fulfilment:** Does the proposed story answer the user's question at the right altitude and for the stated audience? Is an essential step, actor, business rule, or relationship missing?
2. **Grounding and epistemic truth:** Does each architectural claim have adequate evidence? Are logical relationships misrepresented as physical deployment? Are inferred or proposed concepts marked appropriately?
3. **Communication plan:** Will the hierarchy, grouping, sequence, and emphasis be understandable without reading an exhaustive graph inventory?

For composition failures, use `diagram_revise({runId, notes})`. Give specific notes about **what the diagram should say**, what evidence is missing, and what must be preserved. Re-read the revised brief before spending an image-generation call. Never render an unreviewed narrative and then try to hide substantive omissions with SVG edits.

## Render, inspect, correct

Call `diagram_render({runId})` only for the polished, verified, editable version: when the composer read the request that way, or when the person asks for it after seeing a proposal. It is paid work; an exploratory proposal the person has not asked to polish is already delivered. The established rendering path generates an image proposal, reconstructs editable SVG, renders a PNG, and runs verification. Do not replace this with an independently generated image, a hand-written Mermaid diagram, or a fixed graph layout when the user requested Continuum Diagram.

The result may include the reconstructed PNG as native MCP image content. If the result exceeds inline limits, use `diagram_artifact` or available signed URLs. **Tool-returned images are not necessarily visible in the user's client.** Show the actual preview or give an accessible artifact link; never claim it was shown merely because the server generated it. Do not call nonexistent tools, fabricate signed artifact URLs, or state that future BDL/GitHub knowledge integrations are already deployed.

Inspect the **reconstructed final image**, not just the generative proposal or check summary. Evaluate:

- **Semantic fidelity:** identities, edge direction, labels, containment, responsibilities, technology, logical vs. physical boundaries, provenance; no newly invented architectural claims.
- **Visual integrity:** legible text, accurate arrowheads and line endpoints, no label/edge collisions, clear nesting, whitespace, and readable routing.
- **Narrative fulfilment:** central message recognizable at a glance, correct abstraction level, intelligible hierarchy, necessary details present without graph clutter.
- **Epistemic communication:** declared, observed, inferred, speculative, and unknown information distinguishable to the extent supported, with important limitations disclosed.

A clean geometry check is not visual acceptance; a beautiful diagram is not semantic verification. Review all three separately.

Then read `render-vN/communication-vN.md` when the server produced it: a reader that saw ONLY the picture answered an exam written from the pinned model, and the report says what it could and could not get, what it was misled about, and whether reconstruction lost anything the proposal carried. Use it as a second pair of eyes, not a verdict — you still look yourself, and the person still decides. Its `-notes-compose.md` is ready for `diagram_revise`, its `-notes-correct.md` for `diagram_correct`.

In a diagram that explains how something happens, an arrow from an event to its subscriber (or a command to its handler) drawn as **declared** and labelled "received by" / "handled by" is correct: it is the declared `subscribesTo` / `handles` read in the direction the information moves. Do not report it as reversed. Likewise a solid arrow from a step to a service labelled with a message name (for example "AuthorizePayment") stands for a declared path through that message: the step sends it and the service handles it.

**Route defects to the appropriate stage:**

- Wrong meaning, misplaced emphasis, missing concept, inappropriate altitude or aggregation → `diagram_revise`, then rerender and reinspect.
- Correct meaning but wrong text placement, bad line routing, overlaps or geometry → `diagram_correct` with precise observed defects and elements to preserve, then reinspect the corrected result.
- Model or evidence contradiction → repair or clarify the grounded input through Continuum before claiming correctness.

Use purposeful feedback; paid generation, reconstruction, and correction calls should not be repeated without a concrete defect. The established correction path performs a targeted SVG pass, not a fresh image proposal. Some server versions allow only one correction pass; follow current tool descriptions.

### Completeness and legibility

Prefer a complete, intelligible answer over either a hairball or a misleadingly sparse diagram. Start with hierarchy, logical grouping, meaningful edge routing, and visual emphasis. Summarize redundant connections only if meaning remains recoverable from labels or companion evidence. Never bundle reads and writes into one ambiguous dependency, collapse distinct ownership boundaries, or delete model facts to satisfy an arbitrary box limit. A domain is not automatically a deployable container; a logical store is not automatically its own physical database.

If the question needs more detail than one view can intelligibly show, explain the scope and propose another focused view. Do not silently omit essential information.

## Acceptance and delivery

**Complete the user-facing job.** Starting a run, writing an ADL change, producing an internal PNG without presenting it, or listing a run ID does not satisfy "show the diagram." Display the actual artifact or provide a working accessible link, distinguishing a provisional image from a verified SVG. Never say "shown above" when the client has not displayed the image.

**Completion contract.** A Continuum Diagram request is done only when (1) a model is pinned, (2) the request succeeded, (3) the run has a picture, (4) you read its `delivery.kind` and label, and (5) the person can see it. Each response carries a `deliver` block saying what is still owed — read it. A run ID, a committed file, an ADL change or a compile is not completion. If a stage fails, report the stage and the reported reason and stop; never substitute Mermaid or another renderer without the person's permission.

Before reporting completion, state independently:

1. **Grounding / semantic checks:** what the server verified and what it did not.
2. **Narrative fulfilment:** whether the rendered diagram answers the question at the requested viewpoint.
3. **Human-facing visual acceptance:** whether you inspected the actual reconstructed image, and whether it communicates effectively.
4. **Limitations:** known unknowns, inferred/speculative details, intentionally summarized relationships, unsupported assertions of notation, deployment or order, and unverified claims.

Record the pinned snapshot/attestation and model revision in the result. Only describe BDL, technology bindings, repository observations, or reconciliation findings as grounded if they were **actually supplied or retrieved** for this run. Vision-level future capabilities are not evidence that the current server already supports them.

**Every notation makes claims of its own.** Keys, cardinalities and multiplicities; a deployment, container or runtime boundary; a numbered order. The composer is told to draw those only where the model declares them, and the verifier lists any that slip through under `UNSUPPORTED ASSERTIONS` in `verification-reconstructed-vN.md`. Report that line to the person beside semantic fidelity.

If you cannot inspect the image, label it **unreviewed**, not accepted. If checks fail, label the preview **unverified**. Show or link the actual resulting PNG/SVG through supported mechanisms and retain the narrative/brief and provenance artifacts so the user can review both **what the diagram intended to say** and **what it actually drew**.

**Success is not a rendered picture or a passing geometry check. Success is an evidence-grounded, editable visual explanation the intended audience can understand and an architect can confidently share.**
