# Implement against the architecture: after approval, and after implementation

Part of the `implement-against-architecture` skill ([index](../SKILL.md)). Load it once a proposal is approved or you are told to proceed, and before reporting conformance or completion. Section numbers are the skill's own, so a cross-reference such as §7a means the same here and there.

## 7. After approval — adopt, then check

For ADL, the order of acts and who performs each is `continuum icp ready
<transition>`'s answer, never yours (`continuum` skill §1b). Two rules always
hold: **the model is adopted only once the approval fact exists and the person
has adopted it** — chat agreement, or code already written, adopts nothing
(§7.2 of the lifecycle) — and **nothing you ran is a lifecycle fact**: a
passing suite, a clean guard and a compile are evidence a person weighs, never
an act they performed. Code is not held for this; what it relies on is
reported as built against a *proposed* state until adopted. Told to proceed,
read `icp ready`: approved, implement without asking again; if not, repeat
that command. With no transition, implement and label the work as built
against the proposal.

1. **Prepare the approved target.** For ADL, read readiness and perform the
   agent steps it awaits, except `icp adopt`, which the person runs
   (`continuum` skill §1b); the `.adl-change` stays as the transition's
   explanation. Compile the target you will build against — the resulting
   package's model, not state A — and carry its actionable diagnostics into
   the work: the diagnostic id verbatim, the element ids from
   `warnings[].elements`, and which implementation or verification task
   addresses each. Keep **observed**, **proposed** and **approved** apart in
   words. For BDL, edit the authoritative `.bdl` source, then recompile and
   re-inspect to confirm it is the source that was approved.
2. **Implement against the accepted model**, not your memory of the proposal.
   **The moment the work needs an answer the accepted model does not carry,
   go to §8** — including when the missing piece looks like a small extension
   of what was just approved.
3. **Check conformance rather than assuming it.** `continuum_guard` for what
   the Architecture Guard would say on this evidence; `continuum_package_check`
   where a package is built; `continuum_icp_check` for a transition;
   `continuum_workflow_verify {packageDir}` for whether the record those facts
   live in verifies at all — when it does not, no state read from it is
   trustworthy. On drift, `reconcile-architecture` owns what to do: never
   hand-repair state it is built to reason about.

   **"The check did not run" is not "the check passed."** A guard invocation
   can come back without a judgment for reasons unrelated to the
   architecture: no credential, an unreachable Host, a route the deployment
   does not implement, a package never built (`package check` needs a
   `PACKAGE.json`). A git hook may let the commit through, and locally that is
   deliberate — it is still not evidence of conformance. So read the answer
   for WHICH outcome it is — PASS, FAIL, INDETERMINATE (exit 2, or exit 3
   where a judgment was required) or NOT APPLICABLE — say which you got, never
   report an absent answer. For an indeterminate one the honest report is
   "conformance was not established, because X", with X beside what you built.
4. **Report what was approved, what was built, and what still differs.** A
   difference you can name is a finding; one you cannot is a divergence.

### 7a. After implementation — verify, report

Run what actually exercises the implementation — the repository's own tests,
`continuum package run`, `continuum conformance check`, `continuum evidence
check --anchored-at <rev>`, `continuum package check`, `continuum guard ci`
(step 3 for reading its outcome) — and name each result as itself, at the
revision it was obtained at. A compile is not a conformance claim: compiling
the same model again establishes nothing about the implementation. `UNKNOWN` is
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
3. Commit the implementation, declarations, and verifiers. Run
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

Report in one place: the **model digest** built against; the
**implementation revision**; the **verification results**, each as itself;
the **unresolved obligations** with their reasons; the **blind spots**; and
the **lifecycle state** (`continuum icp ready <transition>`, else
`continuum ledger current`) — which no verification result changes.
