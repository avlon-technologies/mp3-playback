# Continuum: routing a diagram request

Part of the `continuum` skill ([index](../SKILL.md)), §1. Loaded when the user
asks to draw, show, polish, revise or propose an architecture diagram.

## The route

Draw, show, polish, revise or propose an architecture **diagram**:
`continuum-diagram` when installed/available; use the current model as
grounding, and preserve proposed versus declared claims. A model on disk is
pinned with `continuum diagram push` (BDL and bindings included, no source
through your context), never re-typed into an import call. Do **not** invoke
model-change or implementation skills just to produce a diagram.

An exact, deterministic semantic **view** of the current model (not a
generated diagram) is a different request: `understand-architecture` §views.

## Diagram delivery and architecture mutation are different tasks

A request to *draw an improved/proposed/polished architecture* authorizes a
visualization, not an ADL/BDL/code edit. The Diagram tool can communicate
undeclared proposals with explicit provenance when supported. Route diagram
intent before applying a change/implementation workflow. When the user
separately and explicitly asks to implement or adopt changes, follow the
governed workflow for that part without losing the requested diagram
deliverable. If Continuum Diagram is unavailable, report that limitation
rather than silently substitute a different renderer.
