---
name: development-package
description: Produce a Continuum development package, the implementation-ready handoff - compiled ADL, bindings, traced Given/When/Then scenarios and a contract, checked by `continuum package build` and `check`. Use when explicitly asked for a development package or handoff. Never implements the app.
---

# Development package (intent → verified handoff)

**Load the `continuum` skill first** — knowledge routing, tool routing,
diagnostics and evidence discipline live there. This file is the
packaging flow only. The guide for the package format and its
authority boundaries is `continuum://guides/development-package`; the
worked example is `continuum://examples/development-package/conversation-room/README.md`.

The deliverable is a **checked package** — not "a folder of documents", not proof the implementation is right:
`GOAL.md` · `model/<system>.adl` + manifest · `model/<env>.adl-binding.json`
· `acceptance/scenarios/*.scenario.json` · derived `IMPLEMENTATION.md`,
`acceptance/README.md`, traces and `PACKAGE.json` — built by
`continuum package build`, which refuses to write anything
until the model compiles, the bindings apply and are complete, and every
scenario reference resolves; `package run` then executes the scenarios.

**One layout** (`continuum://guides/development-package` §2): the
package has the same shape standalone and as a repository's `continuum/`.
The spec names only choices — `name`, `environment`,
`controls`, a change to apply — everything else is discovered from its
canonical location; never write `continuum/` *inside* a package, and
never a semantic file at its root.

```
Goal          why                         prose; adds no claim the model does not make
semantic ADL  what the system means       AUTHORITY inside the package
bindings      how THIS environment does it  the only place a technology may appear
scenarios     what must be true, executably  each names what it verifies
implementation  outside the package
```

## 0a. Conversation-to-handoff accountability (mandatory for a development-ready handoff)

**The task is the complete outcome, not a sequence of file requests.** When a
human asks to "prepare the development package", "make it developer-ready", or
"commit the handoff", take ownership of a single end-to-end deliverable. The
acceptance question is: **Can an implementation agent unfamiliar
with the conversation implement the agreed system from the repository alone,
without material loss or contradiction of intent?**

Read `references/handoff-accountability.md` before writing or changing
artifacts, and again before committing or reporting: the handoff reconciliation matrix, the pre-commit delivery gate,
recovering before escalating, and the required delivery report. Throughout:

- Missing or contradictory material intent blocks delivery.
- Use **native artifacts for their own authorities**. The package
  builder's minimum inventory is **not** the full inventory of what the user may
  have agreed to deliver. Verify both.
- **Do not equate build/check success with runtime conformance or human approval.**
  Report the three separately: package consistency, executed behaviour, and
  accepted decisions.
- A missing tool, inaccessible builder, invalid scenario, stale binding or absent
  `PACKAGE.json` is a diagnostic, **not a completion state**; never hand-author
  proofs or fabricate passing results. After reasonable recovery attempts,
  stop with an exact blocker; do not claim success or silently delegate
  ownership back to the user.
- Never claim acceptance without ledger evidence and authorized identity. Do
  not perform acceptance on a human's behalf.
- Commit only after the pre-commit delivery gate, and only when the user has
  authorized committing.
- Say **READY** only if the agreed handoff inventory is complete, reconciliation
  passes and the applicable pre-commit gates passed. Otherwise say **NOT READY**
  with specific evidence. A tool's inability to verify is **UNVERIFIED**, never
  PASS; quote Guard outcomes as given (PASS, FAIL, INDETERMINATE — exit 2, or exit 3 where a judgment was required — and NOT APPLICABLE).

## 0. In five commands

```
continuum package build  <dir>                 create: discover model/, acceptance/, GOAL.md (spec name kebab-case); compile, bind, derive
continuum package check  <dir>                 verify: CURRENT, or the file that drifted
continuum package run    <dir>                 execute the suite here (a run, never an acceptance)
continuum package accept <dir> --as <you> --verified-against HEAD   the initial acceptance (§9.5)
continuum package export <dir> --out <dir>     export: the portable package, verified on its own
```

`realize` and `bind refresh` maintain binding state (§3); a change is a
transition (§5a). You run build, check, run and export and relay the verdicts;
`package accept` and `continuum ledger record` are the person's acts, handed to them.

## 1. Classify the mode, then establish the state

| You were given | Mode | The state the package rests on |
|---|---|---|
| a goal, an idea, requirements | **new system** | author it with `author-architecture`, then continue here |
| a manifest + `.adl` | **existing model** | that model, compiled — identities preserved, nothing re-minted |
| a model + `.adl-change` | **change** | **state B = apply(A, Δ)** — never A |

Establish the state mechanically before authoring anything else — and
establish it for the state the package will rest on, which in change mode is
**B**:

```
continuum compile <manifest> --state --json                                  A
continuum compile <manifest> --apply <change> --emit-source <dir> --state --json   B, materialized
```

`--state` answers the **attestation** and the **changeState** every binding
and the package must pin; the Environment ids come from the same compile.
`--emit-source` writes B as authored `.adl` + manifest, which is what you then
author and build against — a change whose base does not pin A is refused as
`stale`, and that is reported, never built around. Errors stop here; warnings
are carried into the package and explained (`continuum_diagnostics` for each
id), never silenced. Over MCP the same answer is `continuum_resolve_state
{manifestPath, changePath?}`. (`continuum package resolve` is **toolchain-owned**
and is not a verb the client CLI serves — it refuses with that in so many
words.)

## 2. Author the Goal

Before authoring the Goal, a `.bdl`, a binding document or a scenario (§2–§4),
read `references/authoring.md`: the layout, the shapes to retrieve and the
rules in full.

`GOAL.md`: short, outcome-oriented, what success feels like. It must not
introduce a claim the model does not make. If the user's intent needs a claim the
model lacks, that is an architecture change (`change-architecture`), not
a sentence in the Goal.

## 2a. The business model, when there is one

BDL, one document, no manifest, at `model/<name>.bdl` (only `model/` is
packaged). `continuum business compile <file>` is BDL's
verdict; `package build` refuses an invalid one at stage `business`.

## 3. Author the bindings — technology lives only here

Do not transcribe pins or skeletons by hand — `continuum package realize
<dir> --environment <Name>` creates the pinned skeleton for an Environment
the model declares, and after a semantic change `continuum package bind refresh <dir>` re-pins
every document. Both rewrite the
package in place, so neither runs on an adopted package: there the binding
change is a transition (`reconcile-architecture`).

- **Completeness is judged per Environment**: every owned Deployable,
  Resource, Agent, Event, MessageChannel and Service needs exactly one
  Binding — the build refuses an incomplete environment.
- **Secrets are locators, never values**: `{ "secretLocator": "env://DEEPSEEK_API_KEY" }`.
- **Fake provider first**: the local-development environment binds
  every Agent to the shipped fake provider; a real provider is a second
  environment's document.
- Budget and safety controls go in the spec's `controls` as **recommended defaults**,
  labelled so — the architecture declares no number, and you invent none.

Mint Binding ids with `continuum_mint_ids`; never derive an id from a
name, never reuse a removed one.

## 4. Author the acceptance scenarios — executable, and traced

`acceptance/scenarios/<name>.scenario.json` (shape in the guide §4).
Scenarios prove **declared** behaviour: each claim traces to an element
(`verifies`), each ordering to a Reaction, a Workflow or a delivery
expectation. Where the model is silent do not assert it — or
route it as a gap. Without a reference adapter, the build validates and does not execute,
and `PACKAGE.json` says `executed: false`.

## 5. Build, and read the refusal as evidence

When a build or check refuses, read `references/build-and-client-repository.md`
for the pipeline, stage by stage.

`build` never
executes — `package run <dir>` executes the scenarios on the fake
provider, and `check` reproduces and byte-compares. A refusal names
its stage and the engine's ids: a `stale` binding means the attestation
moved; `resolves to no element` means the scenario claims something the
model does not declare — fix the claim or change the architecture,
never the reference. Whether a change pins this package's state is
`continuum_package_check {packageDir, changePath}`; without it, the pin is
**NOT CHECKED**. A change to an adopted
package is built by its transition (§5a), never by `package build`.

## 5a. In a client repository — the package is `continuum/`, same shape

When the user's repository uses Continuum (`continuum/toolchain.json`
exists, or `continuum install` is wanted), the package root is
`continuum/` (`continuum://guides/client-install`). Prefer the CLI verbs over hand
layout; read their sequence in `references/build-and-client-repository.md`
before running one.

**A resulting package after a transition** is never assembled by hand:
`continuum icp materialize continuum/transitions/<id> --base continuum`
builds it into the transition's own `result/` — as the sanctioned target only
once a person has approved the transition, with `--analysis` building the same
package for inspection before that. Adoption (`continuum icp adopt <transition>
--verified-against HEAD`, when readiness says it is the awaited act, and run by
the person, never by you — `continuum` skill §1b) makes
that result current; there is no adoption without the record. **Which act may
happen next, and who performs it, is
`continuum icp ready <transition>`'s answer and never a sequence restated
here** — hand
the person one command at a time. Say which checkpoint the package now is
(`continuum ledger current`) — the sequence is a label; the digests are the
identity.

## 6. Deliver

Before handing off, read `references/deliver.md`: everything the delivery
carries. The rules:

- when the package leaves the repository, `continuum
  package export <dir> --out <dir>` — exactly the inventory, never the
  workspace; refused unless the source checks;
- a successful `build` is a
  generated package, not a verified implementation or an approval; without a
  toolchain, label everything **UNCOMPILED**;
- say plainly that the model
  digest establishes nothing about an implementation that does not yet exist;
- the gap protocol the
  contract prescribes (`continuum/gaps/<date>-<slug>.md`, then an
  `.adl-change` pinned to this changeState);
- assumptions and open questions — outside every artifact;
- **diagrams, when asked for**: load `continuum-diagram`, then
  `continuum diagram push <package dir>`.

## 7. Scope limits — state them

This skill does not implement, deploy, or generate application code.
The semantic model carries no technology, no budget number and no test
runner: those are bindings, controls and the shipped acceptance runtime.
The derived documents are never authority — if `IMPLEMENTATION.md` and
the `.adl` disagree, the tool has a defect and the model governs. ADL 1.x
is frozen: an intent the language cannot express is recorded as a gap,
never modelled around.
