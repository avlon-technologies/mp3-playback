# Development package: authoring the Goal, the business model, bindings and scenarios

Part of the `development-package` skill ([index](../SKILL.md)). Load it before authoring `GOAL.md`, a `.bdl`, a binding document or an acceptance scenario. Section numbers are the skill's own, so a cross-reference such as §5a means the same here and there.

## The layout, and which artifact holds what

**One layout** (`continuum://guides/development-package` §2): the
package has the same shape standalone and as a repository's `continuum/`.
`model/` holds the semantic state (source, manifest, bindings, claims, a
shipped change, the derived projection and proof); `acceptance/` the
executable specification; the root the spec, the Goal and the derived
documents. The spec names only choices — `name`, `environment`,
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

## 2. Author the Goal

`GOAL.md`: short, outcome-oriented, what success feels like. It must not
introduce a claim the model does not make; end it with the authority
line (the guide has the wording). If the user's intent needs a claim the
model lacks, that is an architecture change (`change-architecture`), not
a sentence in the Goal.

## 2a. The business model, when there is one

BDL, one document, no manifest, at `model/<name>.bdl` (only `model/` is
packaged). Copy its shape, including the required `model { bdl 1.0 … }`
preamble, from `continuum help authoring` (BUSINESS); the grammar is
`continuum://guides/bdl-consumer`. `continuum business compile <file>` is BDL's
verdict; `package build` refuses an invalid one at stage `business`.

## 3. Author the bindings — technology lives only here

Do not transcribe pins or skeletons by hand — `continuum package realize
<dir> --environment <Name>` creates the pinned skeleton for an Environment
the model declares (no Binding entries: the technology is yours to write),
and after a semantic change `continuum package bind refresh <dir>` re-pins
every document, prunes Bindings whose target is gone and lists what is now
unbound (`continuum://guides/development-package` §6.2). Both rewrite the
package in place, so neither runs on an adopted package: there the binding
change is a transition (`reconcile-architecture`). Pin repair is not a
client verb (`package repair` is the toolchain's).

One `model/<environment>.adl-binding.json` per Environment the
package covers, pinning the attestation from §1 (`base.canonicalModel`),
plus a `*.vocabulary-claims.json` per vocabulary you name. Retrieve the
shape before writing it: `continuum://examples/order-platform.production.adl-binding.json`
and LANGUAGE-SPEC §16 (`continuum_knowledge {mode:"search", query:"binding document"}`).

- **Completeness is judged per Environment**: every owned Deployable,
  Resource, Agent, Event, MessageChannel and Service needs exactly one
  Binding — the build refuses an incomplete environment.
- Claims are the closed A.4.3 tokens only; a vocabulary is a dotted name
  (no hyphens); a technology identifier is free (`sqlite-wal`,
  `deepseek-chat`, `fake-model-provider`).
- **Secrets are locators, never values**: `{ "secretLocator": "env://DEEPSEEK_API_KEY" }`.
- **Fake provider first**: the local-development environment binds
  every Agent to the shipped fake provider; a real provider is a second
  environment's document. Provider changes (Anthropic → DeepSeek) are
  binding changes and must leave the attestation untouched.
- Budget and safety controls (`MODEL_PROVIDER=fake`, `MAX_AUTONOMOUS_TURNS`,
  `MAX_SESSION_MODEL_CALLS`, timeouts, retry ceiling, circuit breaker,
  pause/resume) go in the spec's `controls` as **recommended defaults**,
  labelled so — the architecture declares no number, and you invent none.

Mint Binding ids with `continuum_mint_ids`; never derive an id from a
name, never reuse a removed one.

## 4. Author the acceptance scenarios — executable, and traced

`acceptance/scenarios/<name>.scenario.json` (shape in the guide §4): a
kebab-case `name`, `verifies` (root-anchored qualified names or `#ids` —
Requirements, Services, Workflows, Agents, Messages, Guardrails,
BusinessRules), optionally the declared `test` element it realizes, the
`environment`, a `provider` script per Agent name (completion order by
`latency`, `output`, `silence`, `fail`, `failuresBeforeSuccess`,
`malformed`, a `budget`), and `given` / `when` / `then` as **step keys
with args** — the adapter binds keys, humans read `text`.

Scenarios prove **declared** behaviour: each claim traces to an element
(`verifies`), each ordering to a Reaction, a Workflow or a delivery
expectation. Where the model is silent (how a coordinator ranks, what a
malformed answer means beyond "the task failed") do not assert it — or
route it as a gap. Give the important scenarios a `trace.from` message
so the build derives the process-graph trace; an authored
`expectedTrace` is your expectation and is labelled as such.

A **reference adapter** (`acceptance/adapter.mjs`) may ship so the
package is self-verifying — an in-memory realization of the model's
services and workflow over the fake provider, labelled as not the
implementation. Without one, the build validates and does not execute,
and `PACKAGE.json` says `executed: false`.
