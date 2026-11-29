---
name: recover-architecture
description: Recover the architecture of a repository, git ref or PR snapshot as cited ADL with recorded gaps, compiled through the `continuum recover` lifecycle; adoption into continuum/model/ is only offered. Use when asked to recover or extract architecture from code or to refresh a previous recovery.
---

# Recover an architecture (repository → attested, evidence-backed recovery)

**Load the `continuum` skill first.** Authoring mechanics are
`author-architecture`; the evidence→construct mapping is
`continuum://guides/repository-to-source` (the `.adl` surface) or
`continuum://guides/repository-to-model` (adl-json). **Read
`continuum://guides/architecture-recovery` at the start of every recovery** —
the doctrine.

The deliverable is an **attested, evidence-backed recovery of what one
repository establishes at one commit** — never a file that merely parses, never
a model of the code's structure, never the architecture you would have designed.

> **The invariant.** *Recovery records what the architecture appears to be;
> acceptance decides that it is what the repository asserts.* Separate
> lifecycle transitions: this skill performs the first and finishes. It never
> performs the second, never treats a repository as incomplete for not having
> taken it, and never lets tooling that presumes acceptance argue it into it.

## 0. The two halves

Infer the architecture from evidence. Continuum owns provenance, compilation, citations, hashes, packaging and reproducibility. There is no scanner. Never hand-build what the lifecycle guarantees.

```bash
continuum recover init | resume
#   YOU author continuum/recovery/model/, gaps/gaps.json, observations.json
continuum recover compile
continuum recover evidence init
continuum recover evidence check
continuum recover status
continuum recover inspect
continuum recover export             # §8 only
continuum recover verify <export>    # §8 only
```

What each does: `references/lifecycle-and-completion.md`, read when unsure.
Every command takes `--json`. **`status` says what to fix next — read it.**
`continuum recover --help` owns the mechanics. **The session is `continuum/recovery/`, never `continuum/model/`** —
a recovery never writes the latter, even to satisfy a tool that expects it.

## 1. Establish the state, and pin the snapshot

Look for **an accepted model** — `continuum_find` on the repository root (or a
glob for `continuum/model/*.adl-manifest.json`): if one exists, **compile and
read it first** (`understand-architecture`); it is an identity baseline. And
for **a prior session** — `continuum/recovery/`, the lineage carrier (§3).

`init` captures root, name, branch, revision, dirty state, timestamp and
toolchain pin from your own git. **Never fabricate any of it.** First recovery
→ `continuum recover init`; recovered before → `continuum recovery resume`
(§3). A change to a model you keep is reconciled, not re-recovered
(`continuum-authoring` `architectural-learning.md` §3). An existing session is **refused** by `init` rather than replaced: it is
provenance, and its ids are what a later recovery reuses. The recorded
revision is also the baseline a later "what changed since this model?" reads
(`understand-architecture` §10).

**A dirty tree is provenance, not a failure.** It is recorded, the session says
the commit will not necessarily reproduce the recovery, and under §8 it cannot
reach `reproducible`. **Never clean a tree, and never restamp a session.**

Other snapshots — **read `references/snapshots-and-identity.md` first**: a
ref is a `worktree add --detach`; a PR is head and `merge-base` base, both
recovered, then `change-architecture` §5.

Learn before modelling (`continuum` skill §5b; `continuum-authoring` `architectural-learning.md` §2): source-led: an intent scan for questions, your own reading of what runs, then history only as it adds; review before hand-over.

## 2. Inspect before modelling; keep the three laws

Read the repository to locate the boundaries (guide §3); its §3.1 shape prompts
are **prompts, never facts about the repository in front of you**. The guide's
§2 owns the laws: **evidence before inference**; **recover the current
implementation, not the documented target** (a doc/code disagreement is a gap);
**local evidence only** — `A` importing `B` proves `A → B` and nothing about
`B → A`, about ownership, or about the two running together, so a reverse edge
is a gap rather than an inference.

**Recover architecture, not source structure.** Not every file, class or test
is an element. Sparse is acceptable; below the architectural floor, more
elements is worse. Produce the flat inventory (`author-architecture` §2)
after investigation and before authoring.

### Documented intent

**Before investigating, read `references/documented-intent.md`**: search in
proportion for a `VISION.md` or its equivalents, scan it early for questions,
read it beside the code, and check intent coverage at §6. **The running
structure still comes from code.** **Sparse documentation does not stop a
recovery**: report the limit.

### Flat parallel investigation (the default)

**Before investigating, read `references/flat-parallel-investigation.md`** and
follow it: coordinator discovery and a concept register; flat waves of
read-only workers that all report to you (up to four at once, 24 assignments
in all, no nesting); reports examined as claims, spot-checked against source,
with targeted follow-up; and the **understanding gate** before authoring,
where every significant unread scope becomes a recorded coverage gap. A vision
or acceptance scenarios, where the application has them, name the
consequential questions. Record stated rationale as documented, and a test
read apart from a test run. No delegation available: investigate the same
partitions yourself and report that mode.

### Semantic reconstruction checks (required before authoring)

Inspect **execution paths, not only declarations**. **Before authoring, read
`references/semantic-reconstruction.md`** and apply its six checks
proportionately — ownership and boundaries, transactions and side effects,
state machines and exceptional paths, public contracts, operational and
security behavior, storage topology — over its working evidence matrix.
**Before declaring the recovery complete**, run its adversarial pass.

## 3. Identity continuity — the judgment the tools cannot make

**The committed `continuum/recovery/` session is the lineage carrier**:
`continuum recovery resume` reopens it and the prior ids carry — delete it
and the next recovery mints fresh ids.

Resume carries the lineage and the prior ids (`identity.priorElements`) and
nothing more: the session opens with **no model and nothing compiled**, so it
asserts identity, never that the previous recovery is still right. Prior gaps
and evidence arrive under `identity.context` as **context only** — a gap at the
previous revision is not an open gap now, and a line number at the old revision
is not evidence at this one. **The previous export is immutable.**

Reuse a prior id where repository evidence says it is the same entity; mint the
rest with `continuum_mint_ids` in one batch (`recover inspect` reports how many
carried). Judge from evidence — same responsibility, endpoints, store — **never
from name equality**. Never derive an id from a name; never reuse a removed one.

Renamed, moved or re-platformed with responsibilities unchanged: the
same entity — **keep the id**. Same name, different responsibility:
remove + add, fresh id. **Before judging a split, a merge or a doubtful case,
read the verdict table in `references/snapshots-and-identity.md`.**
Where the evidence does not settle it, prefer continuity and record the doubt.

## 4. Author incrementally

Author per `author-architecture` §5–§6 in containment order; manifest version
token = **the snapshot commit SHA**. Small increments: rationale, evidence,
compile, inspect, record what you could not establish. **Prefer narrow repair
over regenerating the model.**

**Author through a generator: read `references/generator-authoring.md`
first.** A declarative inventory and a small local emitter produce ADL,
manifest and citation plan together; repair the inventory entry and
regenerate, never patch the output. It replaces no lifecycle tool.

**Never invent architecture.** Where the repository establishes nothing, omit
the element: an absent claim is recoverable, a fabricated one is a defect.
**Never invent a causal claim** — a Reaction, a MessageChannel, a consumer, a
publisher or an owner is authored **only** where the code establishes it, and
an undeclared causal relation is the honest recovery.

## 5. Compile, status, inspect — continuously

`recover compile` persists the proof **even when it failed** — that is what a
proof is. Read architectural diagnostics as design review **of the recovery**:
`cross-context-resource-access` means the carve is wrong; `dead-event` and
`phantom-event` mark a message whose other side the repository did not
establish. Report them. **Never add the missing consumer, publisher or producer
to clear one** — declare `projects` only where the code visibly subscribes to
**every** Event in the view's `projectsFrom` set.

**A green compile is the floor, not the finish**: it proves the ADL is *legal*,
not that the architecture is complete, correct or evidenced. **Do not invent a
score or a completeness grade.** Report coverage as a numerator and a
denominator, both counted.

## 6. Evidence, and gaps

`recover evidence init` scaffolds the sidecar from the model's ids; attach
citations, then `recover evidence check`. **Write `derived` on every citation**
— `verified` is a *verifier's* to award by resolving anchored bytes; a sidecar
claiming it is refused. No verdict the tools did not produce. Checking is
mechanical and says nothing about whether your reading is right: **never
weaken a claim to make a citation pass**, and **never widen disclosure** beyond
the range that establishes the element (guide §5).

**Gaps are the expected state.** An empty ledger on a real repository means
nobody looked. A gap says what could not be established, what you looked at,
and what would close it (guide §4; protection, §2.3). **Recovery is not architecture review**: do
not fix implementation defects unless asked. **A material disagreement
between a document and the code is a gap citing both sides**
(`references/documented-intent.md` §3–§4: citations, document authority).

**Semantic fidelity gate:** after compiling and checking evidence, run the
gate in `references/semantic-reconstruction.md`. A mechanically valid citation
does not excuse an incorrect description. It includes intent coverage.

**Bidirectional code comparison (required before completion):** compare
code → model for omissions and model → code for unsupported assertions, as
`references/semantic-reconstruction.md` sets out. Repair defects narrowly,
recompile and recheck evidence; record unresolved coverage as gaps.

## 7. Recovery completion — the end of the skill

A recovery is **complete** when the session holds a current authoritative
compile, a citation sidecar whose entries resolve, a gap ledger, and the
observations. **`recover status` is the arbiter.** That is success and the
whole deliverable: the absence of `continuum/model/` is the *correct* state
for a repository that has not accepted an architecture. **Commit the
session** on the owner's say-so. **Do not export** —
exports belong to §8. A complete *session* is never a claim that the recovered
architecture is complete or correct. Before declaring completion or writing
the report, read `references/lifecycle-and-completion.md`.

## 8. The Continuum workspace only — export and handoff

**A named exception for the Continuum project's own repositories, and it does
not apply to a client.** Continuum does not install accepted architecture into
its own source repositories; their recoveries are exported with
`recover export`, verified independently with `recover verify` (a successful
export is not a successful verification), and imported into
`continuum-architecture`. **Applicability comes from known ecosystem context,
never from discovery.** Not certain? Then this does not apply: finish at §7 and
ask.

The procedure and its boundary: `continuum://guides/architecture-recovery`
§8a.

**Where §8 applies, the verified export is part of completion.** Export and
verify need nothing from the import destination: when `continuum-architecture`
is not reachable, still export and verify, and report only the import as not
performed. Before declaring completion, read `continuum recover status`: it
must say `lifecycle exported` and name the `active` export directory —
`active none` means no export exists. Then run
`continuum recover verify <that directory>` and report its result. **Always
pass the directory**: a bare `recover verify` checks the live session and
passes with no export on disk. If either check fails, the recovery is not
complete — fix it, or report the concrete blocking failure. Where §8 does not
apply, say in the report that no export was expected, and why.

## 9. Deliver, and be decisive

Finish with the guide's §8 report, results **as the tool reported them**.
**Report completion as completion.** Scope, stated: **one commit** — a
recovery says nothing about history or runtime; **one package** per
repository; **no bindings, no presentation**.

Run the deterministic steps yourself and carry the recovery to completion —
and, under §8, through export, verify and import — unless a **concrete
blocking failure** stops you. Do not stop at a plan, and do not hand the user
commands you could have run. Do not fabricate architecture, evidence or a
verdict · do not pass over a warning · do not start reconciliation · **do not
perform acceptance, and do not report a complete recovery as anything less
than complete.**

## 10. After recovery — acceptance is a separate transition

When the person expects a buildable package later, identify evidenced
environment requirements and missing owner decisions before first adoption,
and include supported environment declarations in the recovery where warranted.
Do not invent environments, technology claims, goals or acceptance scenarios
to satisfy a package gate, and never supply placeholder gap dispositions or
bypass a stub, export, transition or approval refusal.

**Optional, and the user's decision.** Offer it once — *the recovery is
complete; accepting it into `continuum/model/` is a separate decision the
recovery does not need* — and take no for an answer. **On a yes, read
`references/acceptance.md` before running anything**
(`continuum recover accept <export dir>`; then offer the CI gate —
`continuum ci setup` — and the `CLAUDE.md` discovery note). Throughout:
**read the refusals rather than working around them**;
`--apply` is an adoption that records no principal, so **the person runs the
`--apply` form, never you** (`continuum` skill §1b); **do not author
`continuum/model/` by hand**; approval (`icp approve --as <principal>`) is the
person's act, never yours; never dispose of an `unknown` gap on the user's
behalf; **do not argue from tooling**.
