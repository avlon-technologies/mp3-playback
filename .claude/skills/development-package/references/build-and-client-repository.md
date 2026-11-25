# Development package: building, and the package in a client repository

Part of the `development-package` skill ([index](../SKILL.md)). Load it when a build or check refuses, when a change must be checked against the package, or when the package is a repository's `continuum/`. Section numbers are the skill's own, so a cross-reference such as §5a means the same here and there.

## 5. Build, and read the refusal as evidence

```
continuum package build <dir>     derives in place; the client CLI has no --out, so never build a change in an adopted package
continuum package check <dir>     the inventory and its digests
```

The pipeline (guide §6): resolve → compile → refuse on errors, carry
warnings → bind (applies? complete?) → resolve every scenario reference
→ derive traces, `BEHAVIOUR.md` and `IMPLEMENTATION.md` → write `PACKAGE.json`
(identities, digests, file inventory; no timestamps); `build` never
executes — `package run <dir>` executes the scenarios on the fake
provider, and `check` reproduces and byte-compares. A refusal names
its stage and the engine's ids: a `stale` binding means the attestation
moved; `resolves to no element` means the scenario claims something the
model does not declare — fix the claim or change the architecture,
never the reference. `check` rebuilds and byte-compares every derived
file. Whether a change pins this package's state (`package.changeState ==
change.base.state`) is `continuum_package_check {packageDir, changePath}`;
the CLI's `package check` takes no `--change`. A change to an adopted
package is built by its transition (§5a), never by `package build`; to see
what it does without writing, `continuum_apply` and `continuum preview`.
Without `continuum_package_check`, the pin is **NOT CHECKED**.

## 5a. In a client repository — the package is `continuum/`, same shape

When the user's repository uses Continuum (`continuum/toolchain.json`
exists, or `continuum install` is wanted), the package root is
`continuum/` — the layout inside is exactly the standalone one, with
the semantic state in `continuum/model/` (`continuum://guides/client-install`).
Prefer the CLI verbs over hand layout:

```
continuum package init continuum --environment <Name>                     the spec, once model/ holds a compiling model (author it first)
continuum package build continuum/development-package.json                  re-derive every derived file from the state already in model/; a change goes through a transition
continuum package run continuum                                             execute the scenarios (never part of build)
continuum package check continuum/                                          before trusting or handing off
continuum package accept continuum --as <you> --verified-against HEAD       the initial acceptance (§9.5) — the person runs it
continuum ledger record continuum --verified-against HEAD                   the checkpoint, resting on it — the person runs it
```

**A resulting package after a transition** is never assembled by hand:
`continuum icp materialize continuum/transitions/<id> --base continuum`
builds it through the full pipeline into the transition's own `result/` (the
next state stages inside its transition, never at a repository-root sibling)
and executes the complete suite — as the sanctioned target only once a person
has approved the transition, with `--analysis` building the same package for
inspection before that. Adoption (`continuum icp adopt <transition>
--verified-against HEAD`, when readiness says it is the awaited act, and run by
the person, never by you — `continuum` skill §1b) makes
that result current, carries `ledger.json`, `history/`, `transitions/` and
`gaps/`, and records the checkpoint with its transition in one atomic swap;
there is no adoption without the record. **Which act may happen next, and who performs it, is
`continuum icp ready <transition>`'s answer and never a sequence restated
here** — drive it with the readiness loop (`continuum` skill §1b) and hand
the person one command at a time. Say which checkpoint the package now is
(`continuum ledger current`) — the sequence is a label; the digests are the
identity.

With the MCP server connected, the same verdicts are one call away and
read-only: `continuum_package_check {packageDir, changePath?}` and
`continuum_resolve_state {manifestPath, changePath?}` relay the CLI's
`--json` verbatim. A path argument means the machine the surface reads — which
is yours on the local bridge and not yours on a hosted one (`continuum` skill
§0).
