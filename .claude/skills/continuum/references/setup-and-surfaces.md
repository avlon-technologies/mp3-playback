# Continuum: setup and the three surfaces

Part of the `continuum` skill ([index](../SKILL.md)), §0 and §6. Loaded when
the work needs it: configuring the CLI, deciding which surface can answer a
question about a path, a working tree or a repository, or working from an
agent pack.

## What the CLI needs

With no MCP but the `continuum` CLI, every mechanical answer is a command
against a Host — `continuum compile`, `apply`, `diff`, `guard`,
`evidence check`, `recover`, `package check`, `conformance check`. The CLI
carries no compiler and relays the Host's verdict, so it is as
authoritative as the MCP tools. It needs a Host (`$CONTINUUM_HOST`, else
`continuum/host.json`, else what `continuum login` configured), an auth API
(`$CONTINUUM_API` or that same file) and a credential (`continuum login`;
`continuum auth status` says which you have).

## Three surfaces, and what each can reach

**Three surfaces, and the filesystem boundary between them decides which
questions can be asked at all.** The local **CLI** reads your working tree by
path — the only surface that can judge a repository (a commit, a dirty tree, a
cited module's imports). The local **MCP bridge** reads your filesystem too:
it resolves the paths you pass into disclosed content and forwards the
content. The **hosted MCP** reads nothing of yours — content travels with the
call, or lives in a hosted workspace — so a path means nothing there,
`continuum_find` is local-only, and a working-tree question cannot be asked
at all.

Where a skill says `continuum_find` and the surface does not serve it,
substitute a glob for `continuum/model/*.adl-manifest.json`: nothing
downstream depends on the tool, only on having found the manifest. With
neither, say the location is unknown rather than assuming there is no model.

## Layout and runtime

Node ≥ 24. A repository's development package lives in **`continuum/` at its
root** and its ADL model in **`continuum/model/`** — one layout, standalone or
in a repository.

## With no MCP and no CLI: the agent pack (§6)

You may still have been given an **agent pack** — `REASONING.md` as the
contract, `knowledge/` holding documents laid out by their `continuum://`
uri, `skills/` holding these skills, and `PACK.json` as its manifest.
Retrieval is manual: open `PACK.json`, find the document, read the section.

If you have no pack either, you have the `continuum` skill's own file and the
reasoning contract, and that is all.

**There is no compiler in a pack.** Say so plainly, label any ADL you
produce `UNCOMPILED`, and never state that a model is valid, compiles, or
has an attestation. Offer to verify once a toolchain is reachable.
