# Development package: conversation-to-handoff accountability

Part of the `development-package` skill ([index](../SKILL.md)). Load it before writing or changing artifacts for a development-ready handoff, and again before committing or reporting one. Section numbers are the skill's own, so a cross-reference such as §5a means the same here and there.

## 0a. Conversation-to-handoff accountability (mandatory for a development-ready handoff)

**The task is the complete outcome, not a sequence of file requests.** When a
human asks to "prepare the development package", "make it developer-ready", or
"commit the handoff", take ownership of a single end-to-end deliverable. Do not
mark the request complete because some files were created or a compiler returned
zero errors. The acceptance question is: **Can an implementation agent unfamiliar
with the conversation implement the agreed system from the repository alone,
without material loss or contradiction of intent?**

### Preserve and reconcile the conversation

Before writing or changing artifacts, recover the relevant architectural
conversation, including explicit choices, rejected alternatives, constraints,
behaviour examples, security boundaries, acceptance criteria, and unresolved
questions. Read the existing repository and any prior decision records; do not
silently replace previously agreed intent with convenient defaults. If the
conversation is unavailable, identify the missing source rather than claiming
complete reconciliation.

Maintain a **handoff reconciliation matrix** during authoring, with one row per
material agreement: intent / source or evidence / authoritative artifact and
semantic element / executable scenario or verification / disposition. A row is
complete only when its implementation-relevant intent is represented in the
correct native artifact and its evidence is inspectable. Include negative
requirements and rejected alternatives. Distinguish **represented**,
**explicitly deferred**, **blocked**, and **missing**; missing or contradictory
material intent blocks delivery. Keep the matrix as an authored review artifact
outside generated files (for example `continuum/handoff-reconciliation.md`),
not as a substitute for ADL, BDL, bindings or scenarios.

Use **native artifacts for their own authorities**: semantic architecture in
ADL; business semantics in BDL when part of the agreed scope; technologies in
bindings; behaviour in traced native acceptance scenarios; architectural
choices in ADRs or the governed decision ledger; diagrams from the model where
supported. Do not present a prose technology table as bindings, prose Given/
When/Then as executable scenarios, candidate ADR Markdown as Host-accepted
decisions, or an inferred diagram edge as a declared relationship. The package
builder's minimum inventory is **not** the full inventory of what the user may
have agreed to deliver. Verify both.

### Pre-commit delivery gate

Before committing or declaring the handoff developer-ready:

1. Reconcile the package against the conversation and existing decisions; close
   or explicitly defer every material row with an accountable owner.
2. Compile the target ADL state; compile BDL if in scope; explain
   warnings, unknowns and gaps rather than treating a green compile as fidelity.
3. Realize and validate **complete** technology bindings for the target
   environment, with pins derived from the compiled model, not invented.
4. Build with `continuum package build` and verify the built inventory with
   `continuum package check`. Confirm the generated `PACKAGE.json`, derived
   documents, model identity and scenario-reference coverage actually exist.
5. Execute `continuum package run` where an adapter or implementation exists;
   distinguish validated-but-unexecuted scenarios from passing tests. Inspect
   diagrams for semantic fidelity and clearly mark inferred content.
6. Independently review the handoff **as a cold implementation agent**: check
   whether its tools, interfaces, data contracts, failure modes, trust boundaries,
   deployment, acceptance criteria and unresolved decisions are sufficiently
   specified without relying on chat history. Repair the package and rerun the
   applicable gates if this review finds material omissions.
7. Confirm decision governance separately: proposed Markdown ADRs do not imply
   accepted Host decisions; never claim acceptance without ledger evidence and
   authorized identity. Do not perform acceptance on a human's behalf.
8. **Only then commit** the verified package, when repository write access is
   available and the user has authorized committing. Do not commit incomplete
   work to `main` as a substitute for finishing. If the user explicitly asks
   for a WIP checkpoint, label it unverified and never call it a handoff.

**Do not equate build/check success with runtime conformance or human approval.**
Report the three separately: package consistency, executed behaviour, and
accepted decisions.

### Recover before escalating

A missing tool, inaccessible builder, invalid scenario, stale binding or absent
`PACKAGE.json` is a diagnostic, **not a completion state**. Investigate
supported alternate routes: local CLI, toolchain/project-kit commands,
repository scripts, connected Host/MCP capabilities, and reproducible CI. Use
`continuum package build` to generate `PACKAGE.json`; never hand-author
proofs or fabricate passing results. Do not commit a partially verified package
simply because one route failed. After reasonable recovery attempts, stop with
an exact blocker, commands attempted, evidence, what remains incomplete, and
the minimal next action; do not claim success or silently delegate ownership
back to the user.

### Required delivery report

Present a concise **handoff readiness report** with the repository/commit (if
committed), source intent coverage, ADL/BDL diagnostics, binding completeness,
package build/check verdict, scenario count and execution status, diagram
fidelity, ADR governance status, unresolved gaps and any blockers. Say
**READY** only if the agreed handoff inventory is complete, reconciliation
passes and the applicable pre-commit gates passed. Otherwise say **NOT READY**
with specific evidence. A tool's inability to verify is **UNVERIFIED**, never
PASS; quote Guard outcomes as given (PASS, FAIL, INDETERMINATE — exit 2, or exit 3 where a judgment was required — and NOT APPLICABLE). Keep the report distinct from the generated Continuum contract.
