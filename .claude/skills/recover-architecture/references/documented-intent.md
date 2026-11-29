# Recover architecture: documented intent

Part of the `recover-architecture` skill ([index](../SKILL.md)), §2 and §6.
**Read before investigating a repository.** It says how a recovery finds the
intent a repository has written down, how that intent sits beside the
architecture recovered from code, and what to record when the two disagree.
The doctrine is `continuum://guides/architecture-recovery` §2 and §2.1:
documentation is evidence of intent, code is evidence of implementation, and
the recovered structure is the one that runs.

Code shows what a system does. It rarely says what the system must never do,
why a boundary is where it is, or which parts are a plan. A recovery that
reads only code infers requirements from comments and test names and reports
a documented plan as an unexplained difference.

## 1. Find it: a proportionate search

Look for a `VISION.md` first. Where there is none, look for its equivalents:

- the README's sections on what the product is and how it behaves
- product specifications and requirement documents
- decision records (an `adr/` or `decisions/` directory, a decision log)
- architecture notes and design documents
- a roadmap or milestone plan
- acceptance criteria and acceptance scenarios
- an accepted Continuum model or development package already in the
  repository (`continuum/GOAL.md`, the model's requirements)

A file listing and a search for these names is enough to find them. Do not
read every document in a large `docs/` tree: select by what bears on
boundaries, owners, promises, failure rules and deployment.

## 2. Use it in three places

1. **A brief early scan, before the code.** Read the vision or its nearest
   equivalent, and the headings of the rest. Take from it the product's own
   vocabulary and a list of **questions**: each stated promise, rule,
   boundary and planned change is something the implementation will confirm,
   contradict or leave unbuilt. Note each document's status (§3). The scan
   answers nothing. It does not tell you what runs, and no element is
   authored from it.
2. **The relevant sections, as you trace the implementation.** When you trace
   a part of the system, read what the documents say about that part and
   compare. In a flat parallel investigation, give each worker the questions
   and document sections that fall in its scope; it reports documented
   intent, observed implementation and the difference as three separate
   things.
3. **Intent coverage, in the final fidelity review** (§5).

What runs is established from the implementation at the target revision,
whatever a document says. Where a document and your reading of the code
disagree, read the code again before you conclude; then record the
disagreement (§4), never smooth it over.

## 3. Keep each document's standing

A statement is only as authoritative as the document that makes it. Record
the status where the document or the repository shows it:

| Status | What shows it | How the recovery uses it |
|---|---|---|
| **accepted decision** | a decision record marked accepted or in force; an adopted model or package | stated intent; cite it as accepted |
| **draft** | the document calls itself a draft or proposal, or nothing ratifies it | stated intent of unconfirmed standing; cite it as a draft and record what the owner should confirm |
| **planned target** | a roadmap milestone, a "planned", "later" or "not yet implemented" section | future structure; never a declared element |
| **unknown** | nothing indicates its standing | say so; do not assume it is accepted |

**When two documents disagree, check their authority before choosing.** Look
at status, date, and whether one names the other as superseded. An accepted
decision outranks a draft, and a later document outranks an earlier one of
the same standing only where it says it replaces it or plainly addresses the
same question. Where that settles it, word the intent from the document that
holds and note the superseded one. Where it does not, do not pick: record the
question for the owner as an `unknown` gap citing both documents and the
code.

## 4. What goes in the model, and what goes in the gap ledger

- **The running structure comes from code.** Contexts, services, stores,
  messages and their edges are declared as the implementation establishes
  them, however the documents draw them.
- **Intent the code realizes is declared and cited twice.** A requirement,
  capability or business rule that a document states and the code implements
  is declared, worded as the document states it and narrowed to what the code
  does, with a citation to the document and a citation to the code. A test
  that checks it is cited for what its steps check.
- **Intent the code does not realize is not declared.** A planned boundary, a
  future surface or a promised behaviour with no implementation goes in the
  gap ledger or the observations as documented intent, with its status. It is
  never an element.
- **A material disagreement is a gap with both sides cited.** Say what the
  document states (path and lines, with its status), what the code does (path
  and lines), and what would close it. Use the ledger's existing states: a
  disagreement that someone must rule on is `unknown`; stated intent that is
  simply not built yet, or that needs the owner's confirmation, is
  `needs-evidence`. A disagreement is material when it concerns something the
  model carries: a boundary, an owner, a store, a contract, a failure rule, a
  security rule, a deployment constraint.
- **A documented plan explains a difference; it does not close it.** When the
  code and an earlier model or diagram differ and a document says why (the
  split is a later milestone, the boundary is logical), say so in the gap. The
  gap stays open for the owner.
- **Rationale keeps its source.** A reason a document states is cited to that
  document. A reason you worked out from code or tests is labelled inferred.
  A reason nobody recorded is unknown (`continuum-authoring`
  `architectural-learning.md` §4).

None of this changes the boundary between recovery and acceptance. Reading a
vision does not make the recovery an accepted model, and an accepted decision
found in a document is still recorded, not enacted.

## 5. Intent coverage, before completion

After the semantic fidelity gate, check the documented intent against the
model, in both directions:

- **Each consequential documented item** is declared with both citations,
  recorded as a gap, or set aside as below the architectural floor, with the
  reason.
- **Each declared requirement, capability and business rule** names where its
  wording comes from: a document (with its status), or inferred from code and
  tests.

Report the result as counts with their denominators, and list the documents
you read in full, read in part, and did not read.

## 6. When there is little or no documentation

Continue. A repository with no vision and a thin README is recovered from
code as before. Then:

- say which intent sources you looked for and which exist;
- word requirements from code and tests only where the behaviour is
  consequential, and label each as inferred;
- record one gap stating that intent is undocumented, what that leaves
  unestablished (why boundaries are where they are, what is planned, which
  behaviours are promises and which are incidental), and that the owner or a
  written vision would close it;
- state the coverage limit in the report.

Do not write a vision for the repository, and do not invent intent to fill
the capability and requirement layer. A sparse intent layer with an honest
gap is the correct recovery of an undocumented system.
