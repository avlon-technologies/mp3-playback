# Implement against the architecture: classifying the request and checking the starting model

Part of the `implement-against-architecture` skill ([index](../SKILL.md)). Load it when the classification is not obvious from the table in §1, and before the first compile of the starting model. Section numbers are the skill's own, so a cross-reference such as §7a means the same here and there.

## Scope boundary: visualization is not implementation

A request to **draw, show, propose, improve, revise or polish a diagram** is not an implementation request and authorizes no ADL, BDL, code or transition edit: route it to the `continuum-diagram` skill. The model grounds a proposed diagram; it is not a mandate to adopt speculative parts. When a request includes both, handle the implementation part here and still deliver the diagram, labelled proposal or implementation.

## 1. Classify the request — four outcomes

State the outcome in one line so the user can disagree with it cheaply.

| Outcome | What it means | Go to |
|---|---|---|
| **neither** | the model already answers every question the code needs | §2 |
| **ADL** | the structure changes: what exists, who owns it, what talks to what | §3 |
| **BDL** | what the business MEANS changes: a rule, a policy, a term, an outcome | §4 |
| **both** | the business meaning changes and its realization changes with it | §5 |

### How to decide, concretely

Read the model before answering — `continuum_query` for one element,
`continuum_text_projection` for a bounded slice, `continuum_process_graph` for
anything causal. Do **not** classify from the repository's code, its layout or
its README: those are the implementation, and the question is whether the
*intent* covers what is being asked.

- **ADL** if the request adds, removes, renames, moves or re-owns an element
  (service, actor, resource, capability, message, workflow, bounded context,
  domain), an edge (`dependsOn`, `publishes`, `consumes`, `reads`, `writes`,
  `owns`, `realizes`, `deployedAs`), a constraint, a requirement or a policy —
  or changes *who* is responsible for something already declared.
- **BDL** if it changes what the business means: a capability's purpose, a
  policy or rule, a value definition, a term, an outcome, a modality
  (*stated*, *required*, *observed*?), or an assertion's provenance. A business
  model answers what the organization does and means, independent of any
  system realizing it.
- **neither** if it is entirely inside something already declared: an
  algorithm, a data structure, error handling, performance, logging, a
  refactor preserving every declared element and edge, a test, or a fix making
  code match what the model *already* says.

**When the answer is genuinely unclear, say so and ask.** An honest "this could
be read two ways, and they lead to different work" costs one question. Guessing
costs a wrong model or a silent divergence.

### 1a. Check the starting model — before the work, never instead of it

Compile the **authoritative** model — `continuum compile <manifest>` or
`continuum_compile {manifestPath}` — and, where an implementation exists, run
`continuum guard` and `continuum conformance report`. Split what came back:
**pre-existing problems** this work will not fix (an `error` diagnostic, an
unresolved reference, a guard `FAIL`), said before building; and
**obligations** the work is meant to satisfy (the `UNKNOWN`s, each with its
reason). These are facts you report, never a gate on the work.

## 2. Neither — implement

Say which declared elements the work sits inside, then build it. Naming them
makes it checkable later that you stayed inside them.

**If building it turns out to need something the model does not declare, that
classification was wrong — go to §8.** "Neither" is a finding about the model,
not a commitment to finish without one.

At the end, confirm conformance rather than assuming it — §7 step 3, then §7a.
