# Continuum: tool routes, a refused process graph, and reading diagnostics

Part of the `continuum` skill ([index](../SKILL.md)), §3, §4 and §5a. Loaded when
the work needs it: what a tool must never be replaced by, working through the
CLI instead of MCP, the process graph being refused, or acting on an
architectural diagnostic.

## Anything mechanical goes to a tool (§3)

| Establish | Tool | Never |
|---|---|---|
| is this model valid | `continuum_compile` | "this looks right" |
| what does it declare (scoped) | `continuum_query` | reading the whole model for one fact |
| the model as prose to read | `continuum_text_projection` | the authored JSON, unless the projection is in doubt |
| what follows / what can affect / what leads to | `continuum_process_graph` (`trace`, `impact`, `dependencies`) | inference from names or adjacency |
| why is this hop possible | `continuum_process_graph` `explain` | narrating a plausible story |
| in what order, what is unordered, where is the model silent | `continuum_preview` (a manifest, a package, or a manifest + `.adl-change`) | reading "unordered" as "concurrent", or ordering steps by their names |
| which Guardrails bear on an edge | `continuum_applicable_guardrails` | guessing relevance — and note it answers relevance, never satisfaction |
| what changed between two states | `continuum_diff` | a text diff |
| does this change apply | `continuum_apply` | "it should apply" |
| fresh element ids | `continuum_mint_ids` | inventing UUIDs |
| a diagnostic's meaning | `continuum_diagnostics` | reading the id like a sentence |

## Process-graph calls (§3)

Process-graph calls take `detail:"summary"` first; ask for `full` or `explain`
only when you need the evidence. Quote the tool's classification rather than
translating it, and never strengthen a hop (the contract's CAUSALITY rule;
`understand-architecture` §3 is its working form). **When the process graph is
refused** (observed 2026-11-14 on the local bridge and the CLI: stage `input`,
"one of trace, paths, impact, dependencies or explain is required"), take the
causal trace from `continuum_preview` / `continuum preview` and say the process
graph was unavailable — never fall back to intuition.

## Without MCP (§3)

Without MCP, each row of the table above is a `continuum compile <manifest>`
option — `--query`, `--trace` / `--impact` / `--dependencies` / `--paths` /
`--explain`, `--applicable`, `--diff <B>`, `--apply <change>`, `--state`,
`--detail summary|full`, `--json` — plus `continuum preview`. (`adlc` is the
Continuum repository's own compiler driver, not a command a client has.) Ids
from `node -e "console.log(crypto.randomUUID())"`; knowledge from the
catalogued file.

## Reading a diagnostic as a claim (§4)

`continuum_diagnostics` returns the **registry entry and its owning rule**
(normative) and, separately, a **`nonNormativeHint`** — the usual repair. Keep
them apart in your own words too. An id it reports as `known:false` has no
meaning you may supply.

Then read the finding as a claim about the architecture as declared:
`unrealized-intent` is the intent layer's to-do list, `dead-event` /
`phantom-event` mark a message whose other side nobody established,
`unproduced-read-model` (`adl/1.4`) marks a view whose producer nobody
declared (`projects` is producer responsibility; `projectsFrom` is
provenance — two facts, never one),
`cross-context-resource-access` means the context carve is wrong. Fix the
**model**, not the message — and **never add an element, edge, publisher,
consumer, owner or Reaction the user or the repository has not
established** in order to silence a warning. An explained warning is a
good answer; a fabricated claim is a defect.

## Conformance outcomes (§5a)

Read this before reporting what `continuum conformance check` returned.

`conformance check` says `NOT_EVALUATED` (exit 3) when it read no cited module
and `INSUFFICIENT_EVIDENCE` when relevant source was not read; report either as
what it is, never as conformance. Neither is a pass: with `NOT_EVALUATED`
nothing about the code was evaluated and no result is claimed, and with
`INSUFFICIENT_EVIDENCE` nothing contradicts among what was read while some
cited source went unread.
