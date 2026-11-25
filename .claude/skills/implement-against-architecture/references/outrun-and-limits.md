# Implement against the architecture: the rule, outrunning the model, and the limits

Part of the `implement-against-architecture` skill ([index](../SKILL.md)). Load it when implementation needs an answer the model does not carry, or when unsure whether an act is this skill's to perform. Section numbers are the skill's own, so a cross-reference such as §7a means the same here and there.

## 0. The rule this exists for

> **An unrecorded architectural decision is still a decision. It is just one
> nobody approved, nobody can find, and the next reader has to reverse-engineer
> from code.**

Implementation that quietly assumes a new service, message, owner, dependency
or business rule has moved the architecture without moving the model. That is
the failure this skill prevents — not by forbidding the code, but by making the
assumption explicit as a **proposed** change, so it is never silently absorbed.
Two absolute prohibitions: **never edit the authoritative model to unblock
yourself** (not `continuum/model/`, not a `.bdl` source, not "just to make it
compile" — the model moves by an adopted change and by nothing else), and
**never treat "it compiles" or "it applies" as approval** — each is a
mechanical fact, and whether the change is a good idea is the user's judgment.

## 8. When implementation outruns the model

This is the case the whole skill exists for, and it will happen: you are
building and the model does not answer something the code must answer. A name
it does not declare. An owner it does not name. A message with no publisher. A
rule the business model leaves open.

**The question becomes a PROPOSED change, and the work continues.** Re-classify
(§1), then:

- **Do** record it as a draft — an `.adl-change` (§3) or candidate `.bdl` (§4),
  or a `proposal.md` when it is not yet decided — saying what is missing, what
  the code needs from it, the candidate answers and the one the code assumes.
  Validate the draft with the tools; it is authority 2, and it adopts nothing.
- **Do** keep coding (authority 1), and name the code that depends on the
  proposal, so it is reported as built against a proposed state.
- **Do not** edit the authoritative model to match what you built.
- **Do not** widen an approved change because the addition is "nearly the
  same change". It was approved as what it was; this is a new proposal.
- **Do not** absorb it silently: an assumption the code makes and no record
  names is the defect this skill exists to prevent.

Adoption of the proposal is §6–§7, when the owner wants it. If the question is
real but nobody is ready to decide it, **record it as a gap** rather than
leaving it in your head — an open question with a name is an asset; the same
question inside an implementation is a defect waiting to be found.

## 9. What this skill never does

- Blocks code on a model decision, or adopts a model change into the
  authoritative model before an approval fact binds its transition and the
  person has adopted it.
- Reports code built on a proposal as conforming to the accepted model.
- Presents a compile, a green suite or a `conformance check` row as proof that
  the implementation built the accepted architecture, or reports an `UNKNOWN`
  as a pass.
- Hands a person a chain of lifecycle commands, or any command readiness does
  not name as the awaited human step.
- Infers technology. A `Resource [data-store]` is not a product name.
- Reports an architecture question answered from code, prose or a generated
  view when the model is what was asked about.
