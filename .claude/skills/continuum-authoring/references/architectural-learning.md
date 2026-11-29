# Continuum authoring: architectural learning — Recover, Reconcile, Observe

Part of the [continuum-authoring skill](../SKILL.md). Strategic direction: [Vision V5](https://github.com/avlon-technologies/continuum-architecture/blob/main/VISION-V5.md). Existing normative semantics and authority rules retain precedence. This file is the authoritative description of the default development workflow, the roles in it, the architectural learning methodology and the evidence kinds (§4).

**One methodology, three modes.** The architectural reasoning is the same; how knowledge is acquired differs. **Recovery is source-led. Reconciliation is change-led. Observation is event-led.** The modes differ in starting knowledge and investigation scope, never in rigour:

| Mode | Starts from | Investigates | When |
|---|---|---|---|
| **Recover** (§2) | no model, or none you can rely on | the current implementation at the target, or a bounded part of it; history only in proportion (§2) | after a new product is built; adopting existing software |
| **Reconcile** (§3) | the existing model, its decisions and its pinned implementation checkpoint | the meaningful changes since the checkpoint and everything they affect: source, tests, dependencies, callers | at each later change |
| **Observe** (optional, `observer-workflow.md`) | the checkpoint, during development | each batch of commits as it lands; intervenes on consequential issues | complex, prolonged or high-risk development |

All three read the implementation and its tests, consult history only while it adds understanding, re-establish in the code every inherited claim the work touches or relies on, keep the evidence kinds (§4) apart, and end in review (§5) and preservation (§6). An Observer's record is an input to recovery or reconciliation, never a substitute.

**Three things are called reconciliation.** *Architect reconciliation* is the mode above: it evolves the model's understanding from implementation evidence. *Guard drift reconciliation* (`reconcile-architecture`) is the governed disposition of an adopted package's drift evidence; the semantic draft it needs comes from Architect reconciliation. *Cross-repository reconciliation* combines several repositories' recoveries into one ecosystem model; it is a workspace practice, not a skill.

## 1. The default workflow and who does what

1. **Vision and constraints.** The product vision and its consequential architectural constraints are written down before development. Accepted intent is the yardstick, not your preference.
2. **The Developer builds autonomously:** code, tests, reversible engineering choices. It owns no Continuum artifact and waits for no one. Do not gate, interrupt or require check-ins.
3. **Meaningful commits.** Encourage them: one coherent step each, with a body that states what changed, why, and any consequential choice and the alternative it replaced. The history is your richest record of rationale. The Developer gets one reminder, at the point of preparing a commit or pull request: *"If this change makes a consequential architectural choice, capture the constraint and why you chose this behavior in one or two sentences in the commit body or PR description."* Nothing else is asked. The Developer keeps building without invoking Continuum or updating the model on any commit; recovery and later reconciliation read that recorded rationale as evidence (§4).
4. **You, the Architect, learn the architecture** from the vision, the source structure and dependencies, component responsibilities and boundaries, the implementation logic, its invariants, limits and failure modes, the tests (run, not only read), the meaningful commit history in proportion to what it adds (§2), and any decision records. Ask the Developer only when something material cannot be settled from evidence. Synthesize why the structure is as it is, and which decisions and abandoned alternatives shaped it; never merely translate the final source into ADL or BDL. Recover (§2) for a first model, Reconcile (§3) for a change.
5. **You produce or reconcile the model** (§4).
6. **A fresh reviewer reviews it independently** (§5): accuracy, completeness, depth, contradictions, omissions and unsupported assertions.
7. **You resolve consequential findings,** or disclose them explicitly as unresolved.
8. **You preserve the understanding** for the next change (§6). Adoption into an authoritative model stays the human's.

**When the Developer finishes: which request goes where.** The handoff is one of three requests, and they are not interchangeable:

| The situation | The request | Carried by |
|---|---|---|
| the application has no Continuum model | "recover the architecture": investigate the completed implementation and author its first evidence-backed model | Recover (§2), through the `recover-architecture` skill |
| a model exists | "what changed since the last model?": a read-only comparison of the model with the implementation; asking updates nothing | the `understand-architecture` skill (`SKILL.md` §10) |
| a model exists | "update the model": apply and verify what the evidence warrants | Reconcile (§3), through the `reconcile-architecture` skill (`SKILL.md` §6) |

Recovery coordinates the investigators and synthesizes their findings: the coordinator, the flat read-only workers, their report contract and the understanding gate are described once, in `recover-architecture` `references/flat-parallel-investigation.md`, and the two requests on an existing model reuse it at a smaller scope. This file does not restate it. What this file owns is what the investigation is for (§2), the evidence kinds and how the model is constructed and validated (§4), the review (§5) and the checkpoint (§6).

## 2. Recover: understand, then consult, then author

**Pass 1: the final implementation, on its own.**
- Scan the documented intent first, briefly: the vision where there is one, or its equivalents (README sections, product specs, decision records, architecture notes, a roadmap, acceptance scenarios). The scan gives you the product's language and the questions to ask; it answers none of them. Then, at the target commit, read the source, tests, configuration and dependencies, returning to the relevant sections of those documents as you trace each part (a document is evidence of intent and a claim to check about behaviour, §4). Run the tests and scenarios. Where documentation is sparse, continue from the source and report the coverage limit.
- The vision and the scenarios name the consequential questions. Each one is answered from evidence that fits the claim: the code that performs a behaviour, the effective configuration, the workflow or infrastructure definition that deploys it, a test you ran. A test that exists is not a test observed passing (§4). Where the vision and the implementation diverge, that is a gap to record, not a difference to smooth over.
- For anything larger than one reading, this pass is the flat parallel investigation of `recover-architecture`: you coordinate, the workers read, and you examine their reports as claims.
- Apply the `recover-architecture` semantic-reconstruction checks and its adversarial pass.
- Read asynchronous seams, error paths and malformed-input paths with care. Where a promise depends on timing, malformed or hostile input, restart, or scale, write a small probe instead of trusting a reading.
- Write down the components and who owns which state; the seams and their contracts, including what happens to in-flight work on cancel, replace and kill; invariants and failure modes; the defects you established, with their evidence; the questions you could not settle.
- Record these notes before Pass 2: commit them where you have a branch to write to, otherwise keep them in your working record with the time. Conclusions reached before you read anyone else's are the check on inherited error.

**Pass 2: consult the history and the records, in proportion.** The aim is to understand the current system, not to reconstruct how it was built. Use the `continuum` skill's `repository-history.md` for how to read commits and what to record.
- **Newly developed software with meaningful commits** (a build's recovery): the history is short and written to carry rationale. Read the relevant commits directly, in order, with any decision or observation record. Work out how the consequential boundaries, owners and promises emerged, which decisions shaped them with their alternatives, and which designs were abandoned, and why.
- **Existing or legacy software without a model:** consult history **selectively**, to answer questions Pass 1 left open. Those questions include an unexplained choice, a consequential decision, and why a boundary or owner is where it is. Do not traverse the history exhaustively. Find the commits that bear on a question (`git log -S`, `-L`, `-- <path>`, blame on the lines that matter), and stop when they stop adding understanding. Record each Pass 1 question still open when you stop as a gap or as unknown rationale, with the searches you tried.
- **Trace the consequential choices to the commits that introduced them,** and follow what those commits link to when it is available: the pull request's description and reviews, an issue, a decision record. Attribute documented rationale to that source, and check whether a later change superseded it. Where a diff shows what changed and no source says why, record the change and leave the rationale unknown.
- **A past decision binds nothing by being past.** Re-establish it in the current code before the model relies on it. Record rationale as **established** (stated in a commit, record or document, and consistent with the code), **inferred**, or **unknown**. Never present inferred rationale as established.
- Where history contradicts your Pass 1 notes, investigate until one is shown wrong, and record which.

**Pass 3: author** (§4).

**Scale the depth, and bound the scope.** Investigate in proportion to architectural significance: trust boundaries, owned state, consequential promises and cross-component seams get probes and history; routine code gets a reading. For a large system, recover progressively, one bounded subsystem at a time:
- Name the subsystem, its entry points and the boundaries it shares with the rest.
- Model the parts outside the subsystem only as far as its seams need, and record them as **not yet recovered**, in the gap record and in the recovery's stated scope. They are a coverage gap, not an absence; never present a bounded recovery as the whole system.
- Each later subsystem extends the same model. A part already recovered is not investigated afresh: the later recovery carries it forward from the prior export with its ids, re-cites it at the new revision, and examines only what changed since the prior recovery's source revision (§3; `ARCHITECTURE-RECOVERY.md` §6).

## 3. Reconcile: evolve the model from its checkpoint

**Recovery is an initial investment.** Once the model exists, every later change is reconciled from its checkpoint: you investigate the change and what it affects, never the whole codebase again. **The model and its records are the memory.** A reconcile must be possible from them alone: a fresh agent must always be able to continue from the persisted model, decisions and evidence. An agent's working context may be reused when that is beneficial (a small follow-up while it is still cached, for example), but it is never the memory: whatever the next change needs is written into the records. Where the records do not tell you something you need, record that gap, because the next change may have only the records. Your starting understanding is the existing model, its pinned implementation commit (the `evidence.json` anchor, the ledger's verified-against revision, the prior recovery's source revision, or the base recorded in §6), the recorded decisions and the established constraints. Do not rediscover the whole architecture; do read whatever source the change affects.
1. **Establish the comparison:** `continuum evidence check --anchored-at <target>` lists every file changed since the anchor and every citation whose code moved; with only a recorded base and no anchor yet, `git diff --find-renames <base> <target>`. `repository-history.md` covers ancestry, divergence and a missing pin.
2. **Examine the meaningful changes since the checkpoint,** in order, from the source revision the previous model records through the target revision: the commits and their diffs, the pull request descriptions, reviews and decision records they link to where available, the changed source, its tests, and changed dependencies. Verify the current behaviour in the target tree. Where the prior model has no reliable source revision, describe the discrepancies and qualify when they arose as unknown. Follow changed paths into unchanged callers, consumers and tests: unchanged bytes are not unchanged meaning. Give every changed implementation file a disposition (read, diff, or not architectural and why).
3. **Decide the architectural implication** of each change. Did an owner, boundary, dependency, contract, invariant or promise change? Which identities continue? What must a future change preserve? If only implementation detail changed, record that and leave the model as it stands.
4. **Reconcile the model as a change** (`change-architecture`: an `.adl-change` against the compiled base, with `apply(A, Δ) = B` proved), never as a rewrite. On an adopted package, adoption goes through `reconcile-architecture`'s governed path.
5. **Maintain the evidence with the tool, judge what it cannot.** `continuum evidence refresh` (CLI 0.51.0 or later) keeps unchanged citations and moves unambiguously relocated ones itself. It leaves each **modified**, **removed** or **ambiguous** citation as it was, lists it, and exits non-zero until you dispose of it: judge the assertion against the code at the target, then `--accept <ref>` (the changed code still supports it), edit the ref, or change the model and remove the citation. Never recreate a citation by hand that refresh can relocate, and never accept changed evidence you have not read. Refresh checks citation integrity, not meaning: an assertion whose citation is unchanged can still be invalidated by a change elsewhere (step 2).

## 4. Evidence kinds, and authoring the model

These six kinds are the one vocabulary for what the model asserts. Carry the kind in the construct, not only in prose:

| Kind | What establishes it | In the model |
|---|---|---|
| **Intended** | an accepted commitment: the vision, an accepted requirement, decision or ruling | a `requirement` (or the decision record) |
| **Implemented** | code you read at the target realizes it | `satisfies:` plus a `path:line` citation |
| **Observed** | you exercised the system at a named revision (a run, probe, journey or log) and saw it, but no test in the model repeats it | `desc` or the record, with the command and revision; no edge |
| **Verified** | a repeatable test or scenario, named by its command, that you ran and whose steps observe it | a `test` that `verifies:` |
| **Inferred** | reasoned from evidence, neither read directly nor run | labelled inferred in `desc`; never an edge on its own |
| **Contradicted** | evidence shows it does not hold as stated | the requirement keeps **no** `satisfies:` or `verifies:` edge, even where part of it works; `desc` says what does work |

- **A stated claim is not evidence of behaviour.** A behaviour someone states (a commit body, a notice, a README, a label) is *declared*: a claim to check against the code, not yet any of these kinds. A label or a document never establishes verification, and an `evidence.json` citation marked `verified` means its cited lines are unchanged, not that the behaviour was tested.
- **A document is evidence of intent, at the standing it has.** A vision, product spec, decision record, architecture note, roadmap or acceptance criterion establishes what was intended, never what runs (`ARCHITECTURE-RECOVERY.md` §2). Keep its status where it is known: an **accepted decision**, a **draft**, or a **planned target**. Only an accepted commitment is *Intended* above. A draft's statement that the code realizes may be declared as a requirement, cited to the draft as a draft, with the unratified wording recorded for the owner. A planned target the code does not realize stays in the gap record and is never a declared element.
- *Proposed* (not adopted) and *unknown* are states of a claim, not evidence kinds. A *conflict* is an intended commitment the evidence contradicts.
- **A test verifies only what its steps observe.** A probe that demonstrates a failure verifies nothing.
- **Do not overclaim.** A claim added only so that a gate passes is a defect: disclose the conflict instead.
- **Cite what is evidence, each source for what it establishes.** Cite a document for stated intent, code for the implementation, and a test for what its steps check. For a consequential assertion that means the code where a rule or invariant is enforced, where a requirement is satisfied, the seams and their failure handling, and the tests that verify. Where code realizes a documented requirement, cite both: the document that states it and the code that realizes it. Where the two disagree, the model follows the code and the disagreement is a gap citing both sides. A routine operation, record or detail anyone can find with a search needs no citation of its own. There is no quota either way.
- **Record the rationale with its source.** This is the canonical rule for architectural rationale, and other guidance points here. When you author or update a model, preserve the reason for each consequential choice and cite what documents it, by identifier: the commit, the pull request or the decision record. A decision goes in the decision record; a reason that belongs to one element goes in its `desc` (§6, one home per fact). Where the evidence establishes the behaviour and gives no reason, the rationale is **unknown**: say so, and never supply a plausible one. A reason you reasoned out from code or tests is labelled inferred, never presented as the documented one. A documented reason that a later change superseded is history, not the current reason. How to find the source is the `continuum` skill's `repository-history.md`.
- **Constrain no more than the evidence and accepted intent require.** Leave reversible implementation choices to the Developer. **Prefer a partial, accurate model** to invented completeness.
- **Close out:** the record covers every change to the target (`evidence check`: nothing touched); each consequential item of documented intent (the vision, or its equivalents where there is none) is traced to the model or to a gap, and where the documentation was sparse the coverage limit is stated; cited verification is re-run from a clean checkout; compile, and cite the verdicts.

## 5. Independent review and resolution

When the model will be relied on, have it reviewed by one fresh reviewer, on a different model where one is available. Launch it yourself as a fresh subagent, or, inside an orchestrated build, ask the calling session to launch it.
- **Give the reviewer:** the code at the target, the vision, the model and records, and the test commands. Do not give it your conclusions about them.
- **It reports** numbered findings with severity and `file:line` evidence: contradictions between the model and the code, unsupported or overstated assertions, significant omissions. **It also assesses** whether the kinds are kept apart, and the model's depth. **It changes nothing.**
- **You resolve each finding** in the model, or reject it with evidence, or disclose it as unresolved. A high-severity finding is resolved in the model or disclosed together with an unmet requirement.
- **Never present the model as accepted** before this is done.

## 6. Preserve the understanding, and the checkpoint

Write the outcome where the next Architect starts: the handoff or intent record; decisions with their alternatives; open questions with an owner; defects and their evidence; known limits and coverage gaps.

**One home per fact.** The model holds structure, rules, requirements and each claim's evidence status; the decision record holds decisions, accepted rulings and their alternatives; the evidence map holds citations and the checkpoint; the handoff holds what the next change must preserve and the open questions, as pointers to those; a change's learning record holds what was examined and why it changed. Other records refer to a fact by its name instead of restating it, and are edited in place rather than rewritten. Routine facts a tool can produce (compile verdicts, evidence counts, inventories, trace skeletons) are generated, not typed. Rulings are recorded precisely, with their source, when they are made.

**Record the inspected revision where the next agent will look.** A first recovery's baseline is the revision `continuum recover init` writes to `continuum/recovery/recovery.json` (the manifest version token and any export repeat it). It is what a later "what changed since this model?" starts from.

**The checkpoint** is the `evidence.json` anchor, set by `continuum evidence refresh` in a clean LF checkout of the examined revision. Refresh records the anchor only once the map holds at least one citation. At a new product's kickoff nothing is implemented yet, so the honest initial state is a **recorded base**: name the kickoff commit as the base in the handoff or run record, and anchor when the model first carries implementation citations, normally at the recovery target. A kickoff element may be cited to the scenario that states it, as evidence of intent; never add a citation only so that an anchor can be recorded. The next change reconciles from the anchor (§3).

## What the evidence does and does not show

In the 2026 build-workflow experiments (continuum-architecture `plans/build-workflow-value/RESULTS.md`), recovery followed by independent review and resolution established defects and produced the architecture record in every run; the results may not generalise beyond those products. Live observation helped where a challenge landed before delivery on a multi-commit build. Neither observation nor extra Developer self-review was shown to produce better software than this default. The evidence covers a few small products. Its disclosed limitations include large Developer and evaluator variability, unequal self-review budgets, a freeze-rule interpretation, and tooling versions that changed during one run (see that file). It shows no workflow to be universally superior, and no workflow to be equivalent to another. Reconciliation across successive changes to existing software was not measured.
