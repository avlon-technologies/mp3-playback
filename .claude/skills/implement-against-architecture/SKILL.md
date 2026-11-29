---
name: implement-against-architecture
description: Build an application from a Continuum model, verify code against accepted intent, and propose a model change when code raises an unanswered question. Model-driven builds deliver clause evidence and a Host-signed conformance attestation. Use when asked to build from a model or check code against it.
---

# Implement against the architecture (classify · propose · adopt · check)

**Load the `continuum` skill first** — knowledge routing, tool routing,
diagnostics and evidence discipline live there. This skill adds one thing to
it: **a boundary between what code may do and what the authoritative model
may become.**

**Three authorities, kept separate (LC-9):**
1. **Modify application code** — the developer's and their assistant's. It
   needs no ADL, no ICP and no Continuum artifact. ADL does not authorize coding.
2. **Propose a model change** — anyone, as a draft (`.adl-change`, a
   `proposal.md`, a candidate `.bdl`), validated by the deterministic tools.
3. **Adopt it into the authoritative model** — governed as before: compile,
   apply, a transition and the ledger, with approval and adoption performed
   by the person.

For a build from a Continuum model, follow §7a through attestation. For a
review of existing code, report the assessment requested. Coding may proceed
while a model change awaits adoption.

It delegates: reading the model is `understand-architecture`; an
`.adl-change` and `apply(A, Δ) = B` are `change-architecture`; a handoff is
`development-package`; drift is `reconcile-architecture`. Whether the model
must move, and what waits for adoption, is this skill's.

For existing implementation changes, use the `continuum` skill §5b before classifying their architectural impact.

## Scope boundary: visualization is not implementation

A request to **draw, show, propose, improve, revise or polish a diagram** is not an implementation request and authorizes no ADL, BDL, code or transition edit: route it to the `continuum-diagram` skill. The model grounds a proposed diagram; it is not a mandate to adopt speculative parts. When a request includes both, handle the implementation part here and still deliver the diagram, labelled proposal or implementation.

## 0. The rule this exists for

Two absolute prohibitions: **never edit the authoritative model to unblock
yourself** (not `continuum/model/`, not a `.bdl` source, not "just to make it
compile" — the model moves by an adopted change and by nothing else), and
**never treat "it compiles" or "it applies" as approval** — each is a
mechanical fact, and whether the change is a good idea is the user's judgment.

## 1. Classify the request — four outcomes

State the outcome in one line so the user can disagree with it cheaply.

| Outcome | What it means | Go to |
|---|---|---|
| **neither** | the model already answers every question the code needs | §2 |
| **ADL** | the structure changes: what exists, who owns it, what talks to what | §3 |
| **BDL** | what the business MEANS changes: a rule, a policy, a term, an outcome | §4 |
| **both** | the business meaning changes and its realization changes with it | §5 |

Read the model before answering; do **not** classify from the repository's
code, its layout or its README. When the table does not settle the outcome,
and always for a constraint, a requirement or a policy,
read `references/classification.md` for the test of each. **When the answer is
genuinely unclear, say so and ask.**

### 1a. Check the starting model — before the work, never instead of it

Compile the **authoritative** model — `continuum compile <manifest>` or
`continuum_compile {manifestPath}` — and, where an implementation exists, run
`continuum guard` and `continuum conformance report`. What comes back is facts
you report, never a gate on the work; `references/classification.md` says how
to split it — pre-existing problems are said before building.

## 2. Neither — implement

Say which declared elements the work sits inside, then build it. **If building
it turns out to need something the model does not declare, that
classification was wrong — go to §8.** At the end, confirm conformance rather
than assuming it — §7 step 3, then §7a.

## 3. ADL — the change artifact path

Delegate to `change-architecture`. Before drafting, read
`references/proposal-paths.md` for the three rules this skill will not relax:
a population or correction is a **change**, never a rewrite; never add an
element, edge, owner or reaction to silence a warning — explain it; only `VERIFIED` and `INTENDED`
claims are declared. Then **§6 — present for adoption.**

## 4. BDL — the source-diff path

**There is no `.bdl-change`, and you must not invent one.** The proposal is a
**source diff plus a compile result**, never described as proved the way an
ADL change is. Before writing one, read `references/proposal-paths.md` for the
seven steps. **BDL never mints identity** (R3). Then **§6 — present for
adoption.**

## 5. Both — coordinate, then present once

Settle the **business** delta first (§4), derive the **architecture** delta
from it (§3), check **correspondence**, then present **one** delta and take
**one** approval (`references/proposal-paths.md`). Then **§6 — present for adoption.**

## 6. The stop — before ADOPTION, not before code

§6–§7 gate **adoption into the authoritative model** (authority 3). They never
gate code: coding continues meanwhile, and code that relies on the proposal is
reported as built against a *proposed* state, not the accepted one.

**Present, then stop before adopting.** Do not fold the proposal into the model
in the same breath. While the choices are open, package nothing: no transition, scenario or adapter.
Once they are settled, present the proposed `.adl-change` or BDL delta with
the reviewer brief below; coding does not wait for more. Package only to
adopt — when the person wants it adopted, or policy requires it — and
**before** asking for approval, package the transition
(`change-architecture` §7) with bindings, scenarios and the adapter that runs
them, drafts inside it, then `icp check` and `icp ready`, so approval binds what
was reviewed. Without one the proposal stays a proposal.

What a reviewer needs, and nothing more: **what changes**, in architecture or
business concepts rather than syntax; **the wording it implies** — a realistic
sample of what a user would read, or that none changes; **why**, and what it
makes possible that is not possible now; **is it all needed** — what would be
lost without each addition; simplify first, and say what you cut; **the proof,
labelled for what it is** — for ADL, `apply(A, Δ) = B` with the state digests;
for BDL, the compile result and projection comparison, no `apply` proof
(§4); **what would check it** — each commitment as *executed* (a test or
scenario exercises it), *lexical* (text or structure is inspected) or
*declared only* (nothing checks it), empty classes named, planned checks
marked; the **compile of the proposed target**, with its model digest, as an
observation, never an endorsement; **what it does not settle**, as gaps rather
than omissions; and **what you will implement** once it is accepted, routine
details (bindings, test mechanics) marked apart from architectural decisions.

Ask the person whether the proposal says what they intend, and say back what
they decided and which objections remain — conversation, never written
anywhere as an approval. When it is to be adopted, the transition is packaged
first (above). Then ask for approval, explicitly, and wait, with the `icp approve` command `icp ready` printed for the person to run themselves; chat agreement is not that fact. Approval of the *model change* is not approval of an
implementation plan you have not shown. On a challenge, re-show only what
moved: wording, necessity, checks.

## 7. After approval — adopt, then check

For ADL, the order of acts and who performs each is `continuum icp ready
<transition>`'s answer, never yours (`continuum` skill §1b). Two rules always
hold: **the model is adopted only once the approval fact exists and the person
has adopted it** — chat agreement, or code already written, adopts nothing
(§7.2 of the lifecycle) — and **nothing you ran is a lifecycle fact**. Told to proceed,
read `icp ready`: approved, implement without asking again; if not, repeat
that command. With no transition, implement and label the work as built
against the proposal.

Before step 1, read `references/adopt-and-verify.md`.

1. **Prepare the approved target.** For ADL, read readiness and perform the
   agent steps it awaits, except `icp adopt`, which the person runs.
2. **Implement against the accepted model**, not your memory of the proposal.
   A missing answer goes to §8 — including when the missing piece looks like
   a small extension of what was just approved.
3. **Check conformance rather than assuming it**, with the checks
   `references/adopt-and-verify.md` names. On drift, `reconcile-architecture`
   owns what to do: never hand-repair state it is built to reason about.
   **"The check did not run" is not "the check passed."** Read the answer
   for WHICH outcome it is — PASS, FAIL, INDETERMINATE (exit 2, or exit 3
   where a judgment was required) or NOT APPLICABLE — say which you got, never
   report an absent answer.
4. **Report what was approved, what was built, and what still differs.**

### 7a. After implementation — verify, report

Run what actually exercises the implementation (first read the list in
`references/adopt-and-verify.md`) and name each result as itself, at the
revision it was obtained at. A compile is not a conformance claim. `UNKNOWN` is
reported with its reason, never as a pass.

**Completion for a build from the model.** Apply this workflow to an initial
build or a requested implementation of a model change.

1. Inventory the ADL requirements, BDL obligations, and individual clauses in
   the requested scope. For each clause, identify the linked evidence and the
   behavior or structure it observes. Keep uncovered clauses in the inventory.
2. Reuse evidence that exercises the implementation and establishes the clause.
   For gaps, declare the claim against the model and write a verifier that
   observes the real implementation. Run `continuum conformance check <package>
   --worktree --json` during development. Fix mismatches and missing coverage.
   If a clause cannot be verified, report the clause and the missing observation.
   Declaring a claim, its dependency-free verifier, or `NOT-REQUIRED.json`:
   `references/declaring-claims.md`.
3. Commit the implementation, declarations, and verifiers. When a change
   makes a consequential architectural choice, record the constraint that
   drove it and why you chose this behavior in the commit body or PR
   description. Run
   `continuum conformance check <package> --commit <sha> --json`. Require
   both the Host's `CONFORMS` status and evidence at L1 or higher for every
   in-scope clause. Compare the assessment to the model inventory, including
   clauses that have no evidence entry.
4. For the accepted target, request the Host's signed judgment with
   `continuum compile <package> --attest-conformance --commit <sha> --json`.
   Confirm the signed record reports `CONFORMS` for the delivered revision
   and target model. Report the SHA, model digest, and signed record location.
   If recording fails, report the reason and leave attestation pending.
   For work against a proposal, report the verification results against that
   proposal and resume this completion check against the adopted target.

Report in one place, as `references/adopt-and-verify.md` lists — including
the **lifecycle state** (`continuum icp ready <transition>`, else
`continuum ledger current`), which no verification result changes.

## 8. When implementation outruns the model

**The question becomes a PROPOSED change, and the work continues.** Re-classify
(§1), read `references/outrun-and-limits.md`, then **do** record it as a
draft — an `.adl-change` (§3) or candidate `.bdl` (§4), or a `proposal.md` when
it is not yet decided; **do** keep coding and name the code that
depends on the proposal; **do not** edit the authoritative model to match what
you built, widen an approved change, or absorb the question silently. If
nobody is ready to decide it, **record it as a gap**.

## 9. What this skill never does

Read `references/outrun-and-limits.md` for the full list. It includes:

- Presents a compile, a green suite or a `conformance check` row as proof that
  the implementation built the accepted architecture, or reports an `UNKNOWN`
  as a pass.
- Hands a person a chain of lifecycle commands, or any command readiness does
  not name as the awaited human step.
- Infers technology. A `Resource [data-store]` is not a product name.
- Reports an architecture question answered from code, prose or a generated
  view when the model is what was asked about.
