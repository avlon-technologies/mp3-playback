# Recover architecture: semantic reconstruction checks

Part of the `recover-architecture` skill ([index](../SKILL.md)), §2 and §6.
Loaded before authoring the recovered model (the six checks), before
declaring the recovery complete (the adversarial pass and the bidirectional
code comparison), and after compiling and checking evidence (the semantic
fidelity gate).

## Semantic reconstruction checks (required before authoring)

Inspect **execution paths, not only declarations**. Build a compact working
evidence matrix for the architecturally significant behaviors and interfaces:
claim → source locations → observed implementation → confidence/uncertainty.
This is a reasoning aid, not a replacement for the recovery evidence sidecar or
the compiler's verdict. Apply these checks proportionately to the repository:

1. **Ownership and boundaries.** Trace HTTP handlers, jobs, events and other
   entry points to the module that actually performs each write. Distinguish
   entry points, code modules, logical responsibilities, deployment units and
   separately owned services. Multiple callers do **not** establish multiple
   writers/owners; a table grouping does **not** establish a separate physical
   database or transaction boundary. Before reporting shared-write coupling,
   identify the concrete write implementations and the transaction owner.
2. **Transactions and side effects.** Follow call chains into database
   transactions, external payment/messaging calls, and subsequent callbacks.
   Claim shared atomicity only when one demonstrable transaction encompasses
   the operations. Sequential calls that each open a transaction are **not**
   one transaction. Separate observed atomicity from intended consistency.
3. **State machines and exceptional paths.** Read the actual transition
   guards and privileged mutations. Enumerate allowed and forbidden transitions
   by actor/path. Trace cancellation, expiry, retries, asynchronous webhooks,
   and failure handlers before summarizing a business rule. Do not conflate
   "can be marked paid by payment code" with a general unpaid→paid transition.
4. **Public contracts.** Determine request/response shapes from serializers,
   response construction, schema validators and tests—not merely internal
   domain types or names. Check nesting, field names, nullability, omitted
   values, arrays, deleted-reference behavior, and nested view/quote fields.
   If no source establishes the exact wire shape, mark it uncertain rather
   than asserting a convenient DTO.
5. **Operational and security behavior.** Inspect effective configuration and
   tests for API-wide and per-route rate limits, headers/CSP, authorization,
   secrets handling and retention. Quote exact thresholds with their windows;
   do not invent retention or deployment policies. If tests assert a
   requirement not otherwise expressed, record the tested behavior and its
   evidential limits.
6. **Storage topology.** Distinguish physical databases from logical table
   groups; follow foreign keys and cross-table transactions before claiming
   independent data stores. A conceptual partition must not be described as a
   physically isolated store.

## Evidence and uncertainty

Classify each consequential statement as
*observed*, *inferred*, or *unknown* in working notes and report contested
interpretations explicitly. Source citations prove that referenced bytes
exist; they do not prove the interpretation is semantically correct. Do not
label speculative architecture as implemented fact. Architectural diagrams
may still be completeness-first and include clearly identifiable inferred
or speculative elements; do not constrain diagram composition to only
verified boxes. The recovered **as-is model** must remain faithful to the
implementation and separate proposed redesigns from recovered facts.

## Adversarial pass

Before declaring the recovery complete, attempt to
falsify each high-impact claim using a second reading of the actual call
path/response construction. Specifically ask: "Am I mistaking an entry point
for an owner, a sequence for a transaction, a proposed boundary for an actual
deployment, or an internal type for wire JSON?" Correct wrong claims in
place, preserving identities; move unresolved questions into gaps. Do not
reinterpret a compiler warning alone as proof of an implementation defect:
first test whether the recovered boundary caused it.

## Semantic fidelity gate (§6)

After compiling and checking evidence, compare
the model's architecture boundaries, business rules, transactional claims,
public DTOs, and operational limits against the evidence matrix above.
Correct discrepancies and recompile/check evidence. Record unresolved
interpretations as gaps. A mechanically valid citation does not excuse an
incorrect description. Report the scope of this semantic review without
claiming tool-certified semantic verification.

**Intent coverage is part of this gate** (`documented-intent.md` §5). Each
consequential item of documented intent is declared with a citation to the
document and to the code that realizes it, recorded as a gap citing both
sides, or set aside as below the architectural floor with the reason. Each
declared requirement, capability and business rule names where its wording
comes from: a document, with its status, or inferred from code and tests.
Check that no element declares a structure only a document describes. Where
documentation was sparse, state the coverage limit instead of filling it.

## Bidirectional code comparison (required before completion)

Before reporting completion, compare code → model for omissions and model →
code for unsupported assertions. Use language-appropriate inventories of
entry points, outbound interfaces, persistence, messages, dependencies,
configuration and other material behavior, together with execution-path
reading. Check host-wide policies and exceptional paths explicitly. Reconcile
candidate mismatches against source; distinguish collection changes from
persistence, comments from execution and logical groupings from deployables.
A rule cited to a comment is checked against the code beneath it, and the
conditions under which the code departs from the comment are part of the
claim. Record counts with explicit denominators and limits of any heuristic.
Repair recovery defects narrowly and recompile/recheck evidence; record
unresolved coverage and contradictions as gaps. No source changes.

Use static conformance tooling only when its supported languages, package
state and prerequisites actually permit evaluation. Do not build or adopt a
package merely to run a check during recovery. If it is unsupported, report
NOT_EVALUATED or the actual tool outcome and label manual checks as manual,
not certified. An unbuilt-package guard failure does not establish an
implementation discrepancy.
