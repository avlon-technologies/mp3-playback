# Recover architecture: the lifecycle commands, completion, and the report

Part of the `recover-architecture` skill ([index](../SKILL.md)), §0, §7 and
§9. Loaded when you need what each `continuum recover` command does, and
before declaring a recovery complete or writing its final report.

## The doctrine and the delegations

`continuum://guides/architecture-recovery` is read at the start of every
recovery — the doctrine (evidence laws, inspection prompts, gap taxonomy, what
each check proves, the report shape); the skill itself is the sequencing and
the judgment calls. Its §8a carries the Continuum-workspace
export and handoff (the skill's §8): the procedure, the refusals, the
provenance precision rule and the import-is-not-reconciliation boundary.

## The lifecycle commands (§0)

```bash
continuum recover init | resume      # a session, with provenance
#   YOU author continuum/recovery/model/, gaps/gaps.json, observations.json
continuum recover compile            # the authoritative compile; persists a proof
continuum recover evidence init      # the sidecar, scaffolded from the model's ids
continuum recover evidence check     # do the citations still hold?
continuum recover status             # where the session is; what is still missing
continuum recover inspect            # what the recovered model declares
continuum recover export             # §8 only: immutable, every file hashed
continuum recover verify <export>    # §8 only: recompiled from the export alone
```

Every command takes `--json`. **`status` says what to fix next — read it.**
`continuum recover --help` owns the
mechanics. **The session is `continuum/recovery/`, never `continuum/model/`** —
a recovery never writes the latter, even to satisfy a tool that expects it.

## Recovery completion — the end of the skill (§7)

A recovery is **complete** when the session holds a current authoritative
compile, a citation sidecar whose entries resolve, a gap ledger, and the
observations. **`recover status` is the arbiter.** That is success and the
whole deliverable: a recovered repository is not incomplete, not pending, not
waiting on anything, and the absence of `continuum/model/` is the *correct*
state for a repository that has not accepted an architecture. **Commit the
session** (the lineage carrier) on the owner's say-so. **Do not export** —
exports belong to §8. A complete *session* is never a claim that the recovered
architecture is complete or correct.

**Where §8 applies, completion is the verified export, not the session.**
`recover status` is satisfied at `lifecycle exportable`, which is one step
short. Completion there requires all three, read from the tools:

1. `continuum recover status` reports `lifecycle exported`;
2. the same status names an `active` export directory (`active none` means
   no export exists);
3. `continuum recover verify <that directory>` passes. The directory is
   mandatory: the bare form checks the live session and passes with nothing
   on disk.

An unreachable import destination blocks only the import. Export and verify
locally, and report the import as not performed, with the reason.

## Deliver, and be decisive (§9)

Finish with the guide's §8 report: **Recovery · Architecture recovered · Key
evidence · Findings · Gaps**, and in a §8 repository **Verification · Import ·
Boundary**. State findings rather than fixing them, give every result **as the
tool reported it**, and report the observable surface and the evidence
coverage, never an element count alone. **Report completion as completion.**
Scope, stated: **one commit** — a recovery says nothing about history or
runtime; **one package** per repository; **no bindings, no presentation**.

Run the deterministic steps yourself and carry the recovery to completion —
and, under §8, through export, verify and import — unless a **concrete
blocking failure** stops you. Do not stop at a plan, and do not hand the user
commands you could have run. Do not fabricate architecture, evidence or a
verdict · do not pass over a warning · do not start reconciliation · **do not
perform acceptance, and do not report a complete recovery as anything less
than complete.**
