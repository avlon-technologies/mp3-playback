# Implement against the architecture: the proposal paths (ADL, BDL, both)

Part of the `implement-against-architecture` skill ([index](../SKILL.md)). Load it before drafting a proposed ADL change, a BDL change, or one that needs both. Section numbers are the skill's own, so a cross-reference such as §7a means the same here and there.

## 3. ADL — the change artifact path

`change-architecture` does this work — establishing state A, deciding the
architecture in concepts, authoring the `.adl-change` against the repository's
change record, and proving `apply(A, Δ) = B`. Delegate to it rather than
re-deriving its steps here. What this skill adds is the **stop**, and three
rules it will not relax:

- a population or correction is a **change**, never a rewrite — that is what
  keeps element identity stable, so a later `continuum_diff` reports a rename
  as a rename;
- **adding an element, edge, owner or reaction to silence a warning is not a
  change and is never permitted** — it is a lie with a digest behind it. An
  unrealized-intent warning can be the honest finding; explain it instead;
- where the change records claims, only `VERIFIED` and `INTENDED` may be
  declared, and an `INTENDED` claim says so in its `desc`. `PROPOSED`,
  `UNKNOWN` and `CONFLICT` are not declared at all — they are gaps.

Then **§6 — present for adoption.**

## 4. BDL — the source-diff path

**There is no `.bdl-change`, and you must not invent one.** BDL change
semantics are deliberately ABSENT rather than stubbed — no diff, no apply, no
change artifact, no change source — and the MCP contract's `BUSINESS_ABSENT`
names each capability that does not exist and why. Read that record rather
than guessing, never emulate what it says is absent, and never describe a BDL
change as if it were proved the way an ADL change is: the two paths are
asymmetric because the languages are. The authority, the interfaces and what
BDL does not do: `continuum://guides/bdl-consumer`.

So the proposal is a **source diff plus a compile result**:

1. **Read the current model** — `continuum_business_inspect` (`view` is the
   closed set `elements` | `worklist`; there is no filter, because BDL has
   fixed projections rather than a query language) and
   `continuum_business_text_projection` for the readable form.
2. **Write the proposed `.bdl` as a candidate** beside the authoritative
   document, never over it; `continuum_business_parse` says whether it reads
   as a BDL model at all.
3. **Compile it** — `continuum_business_compile`. Diagnostics carry `rule`
   and `jurisdiction`, and nothing resolves a BDL rule id to a registry:
   quote the rendered diagnostic, never invent a lookup.
4. **Diff the CANONICAL source, not your draft** — `continuum_business_emit`
   returns each model as authored `.bdl`, so emit both and compare those.
   Diffing a draft shows your formatting as change and hides a real change
   that reformats.
5. **Show the behavioural delta**, which no tool derives: the canonical
   diff; the `elements` and `worklist` views before and after; valid/invalid
   with every diagnostic that appeared or disappeared; and in words, which
   rule, policy, term or outcome now means something different and what
   follows for anyone relying on the old meaning.
6. **BDL never mints identity** (R3): a new element's id is authored by a
   human, deliberately. Do not generate one; do not reuse one.
7. Where both languages are present, `continuum-bdl`'s
   business-to-architecture correspondence checkers say whether the two still
   agree. Use them; never assert correspondence by reading.

Then **§6 — present for adoption.**

## 5. Both — coordinate, then present once

Order matters, and it follows from what the two languages are for: **BDL says
what the business means; ADL says how a system realizes it.** So:

1. Settle the **business** delta first (§4). Meaning is upstream of
   realization, and an architecture built to realize a rule nobody has agreed
   on is work done twice.
2. Derive the **architecture** delta from it (§3), and say explicitly which
   business change each architectural change serves.
3. Check **correspondence** between the two before presenting: a pair that
   does not correspond is one incoherent proposal.
4. Present **one** delta with both halves, and take **one** approval: the
   halves are not independently adoptable.

Then **§6 — present for adoption.**
