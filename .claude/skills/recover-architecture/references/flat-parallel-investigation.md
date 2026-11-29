# Recover architecture: flat parallel investigation

Part of the `recover-architecture` skill ([index](../SKILL.md)), §2. **Read
before investigating a repository**, and follow it through the understanding
gate before authoring anything. It is the one description of the
coordinator-and-workers investigation: `understand-architecture` §10 and
`reconcile-architecture` §6 use the adaptation at the end of this file instead
of restating it.

The shape is **flat and wave-based, never recursive**: one coordinator, sibling
workers that all report to it. Keep the source-led laws of the skill's §2, its
semantic reconstruction checks and the recovery/acceptance boundary. A
partition, granularity or modelling decision that suited one repository is
never a rule for the next.

## The procedure

1. **Coordinator discovery.** Read repository entry points, architecture
   documentation, manifests, configuration, representative execution paths,
   tests and relevant history. Where the application was built from a vision
   or acceptance scenarios, read them first: they name the consequential
   promises, and each becomes a question some worker must answer from the
   implementation. Where there is no vision, scan its equivalents the same
   way (`documented-intent.md` §1–§2): the scan supplies vocabulary and
   questions, never the structure. Partition the system provisionally by responsibility, not
   mechanically by directories. Include cross-cutting infrastructure, tests and
   operational/deployment evidence as applicable. Record a working concept
   register with stable temporary keys, scope, responsibility hypotheses,
   exclusions and relationships. Produce a compact conceptual diagram or
   relationship sketch as a working investigation view, not an accepted
   architectural artifact.
2. **Flat worker waves.** Delegate independently scoped investigations to
   read-only agents, with up to four concurrent workers and at most 24 total
   assignments including follow-ups and retries per recovery. All workers
   report directly to the coordinator; no nested delegation, logical depth
   labels or recursive work tree. Use Explore or an equivalent read-only
   agent where available. If no delegation is available, investigate the same
   partitions yourself, keep the register and the gate, and report the
   different execution mode; never describe it as a parallel investigation.
3. **Worker assignment.** Supply pinned snapshot, concept key, scope paths
   (not a restriction against necessary evidence), sibling scopes to avoid
   duplicating, specific questions, the documented-intent questions and
   document sections that fall in its scope, and the reporting contract below. Workers
   read execution paths, not merely declarations, and may inspect relevant
   history. Do not let workers edit source, model or shared lifecycle state.
4. **Worker report.** Return structured identity/purpose, observed versus
   documented versus inferred claims, boundaries and ownership, behavior
   (including invariants, failures, transactions, security and concurrency),
   relationships with directional path:line evidence, a claims table with
   counterevidence and uncertainty, candidate first-class concepts, examined
   and unread scope, and open questions. Where a document states intent for
   the scope, report what it states with its location and status (accepted
   decision, draft, planned target), what the implementation does, and any
   difference, as three separate things. Where a source states **why** a
   choice was made (a comment, a decision record, a commit body), report the
   stated reason with its location, labelled documented rationale; for a
   consequential choice, also the commit that introduced it and anything that
   commit links to (pull request, review, decision record). For a
   behavior a test asserts, say whether the test was only read or was run and
   observed passing, with the command. Retain the original reports and
   evidence anchors so aggregation cannot silently lose behavioral knowledge.
5. **Coordinator synthesis and targeted follow-up.** Treat reports as claims
   requiring examination, not authoritative facts. Spot-check high-impact
   claims directly against source; resolve overlap, contradictions, ownership
   and cross-component paths. Revisit the concept register and diagram.
   Decide which reported concepts merit independent flat assignments;
   merge duplicates and record decisions. Schedule focused follow-up waves
   for architecturally material unread scope, disputed claims and new concepts
   when budget permits. Follow-up workers remain peers, not children of other
   investigations. Keep a finite queue keyed by scope/question, do not repeat
   completed work without a concrete reason, and do not replenish the budget.
6. **Understanding gate.** Before authoring, summarize what is understood
   about system structure, behavior, cross-cutting rules, boundaries and
   relationships. Record every significant unread scope as a coverage gap
   with its consequence and what would close it. Explicitly disclose the
   decision and reason for proceeding with gaps (including budget or cost);
   never silently treat the first wave as complete understanding. Where a
   vision or acceptance scenarios exist, each consequential item is traced to
   what the implementation establishes or to a gap that says where the two
   diverge; the same holds for whatever documented intent stands in for a
   vision (`documented-intent.md` §4). Apply the semantic reconstruction checks
   (`semantic-reconstruction.md`). Persist the register, diagram/sketch,
   worker reports, follow-up decisions and run metrics in run-local working
   artifacts outside lifecycle-managed outputs; do not include sensitive
   source excerpts or commit scratch files by default.
7. **Run reporting.** In the final report, record the method (flat parallel,
   or the mode actually used), snapshot, model/effort if known, workers,
   waves, follow-ups, elapsed time, worker and coordinator tokens when
   measurable, coverage and gaps, tool results and deviations. Distinguish
   missing measurements from zero. Never equate element count or citation
   count with correctness.

## What the model keeps from the investigation

- **Evidence appropriate to the claim.** Implemented behavior rests on the
  code that performs it; a configured limit on the effective configuration; a
  delivery or deployment claim on the workflow or infrastructure definition
  that enacts it; a verified behavior on a test that was run. The kinds are
  `continuum-authoring` `architectural-learning.md` §4, and a test that exists
  is not a test observed passing.
- **Supported rationale.** Recorded as `continuum-authoring`
  `architectural-learning.md` §4 sets out, which is the canonical rule: the
  reason for a consequential choice is preserved and cited to the commit, pull
  request or decision record that documents it, and where the evidence
  establishes the behavior but gives no reason the rationale is unknown. How
  to trace a choice to its commit: `continuum` skill
  `references/repository-history.md` step 4.
- **The baseline.** `continuum recover init` records the inspected revision
  and dirty state in `continuum/recovery/recovery.json`, the manifest version
  token is the same commit, and an export repeats both in its `recovery.json`
  and `RECOVERY.md`. That record is how a later agent answers "what changed
  since this model?" (`continuum` skill `references/repository-history.md`,
  the read-only comparison). Name the revision in the report; never restamp it.

## Adapting it to a comparison or a reconciliation

`understand-architecture` §10 (read-only: what changed since the last model)
and `reconcile-architecture` §6 (bring the model up to date) investigate a
**difference**, not a whole system, so the same shape runs on a smaller scope:

- **Decide after inspecting the delta, never before.** A count of changed
  files decides nothing.
- **One agent, directly,** for a narrow question or a tightly coupled change.
  Workers cost more than they return there.
- **Coordinator and flat workers** when there are several independent impact
  questions: one focused investigation per worker. Partition by the affected
  model areas (contexts, owners, contracts), not by commit or directory.
  Each assignment carries the model slice that area declares, the baseline
  and target revisions, the changed paths in its scope and the worker report
  contract above; the worker also reports what the model says against what
  the code shows now.
- **Then the coordinator's own work, which is never delegated:** resolve
  overlaps, follow each change across the boundaries it touches (unchanged
  callers, consumers, contracts, deployment), spot-check the consequential
  claims against source, and only then conclude.
- The assignment budget, the no-nesting rule and the understanding gate apply
  as written. The comparison's input is the persisted model as it stands;
  workers never write to it, to the decision space or to lifecycle state.
