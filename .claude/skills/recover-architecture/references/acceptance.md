# Recover architecture: after recovery — acceptance is a separate transition

Part of the `recover-architecture` skill ([index](../SKILL.md)), §10. Loaded
only when the user has said yes to accepting a completed recovery into
`continuum/model/`, before running any accept command.

**Optional, and the user's decision.** Offer it once — *the recovery is
complete; accepting it into `continuum/model/` is a separate decision the
recovery does not need* — and take no for an answer. On a yes, the command is
`continuum recover accept <export dir>` (it takes an export: a repository
accepting its own recovery exports for a consumer that exists).

## The two cases

- **No accepted model yet** — add `--initialize`: the one case where recovered
  bytes land directly. `--apply` installs them at `model/` and records the
  first checkpoint, whose `origin` names the export. That is an adoption, and
  like `icp adopt` it records no principal, so **the person runs the `--apply`
  form, never you** (`continuum` skill §1b): you may run it without `--apply` to
  produce the draft they review, then hand them the exact command. **Do not author
  `continuum/model/` by hand** — that discards the recovery's element
  identities and provenance. Acceptance does not author
  `development-package.json` or `GOAL.md` (intent, not testimony);
  `development-package` finishes the package once an environment exists.
- **A model is already accepted** — the same command without `--initialize`
  derives a change against it and writes a **draft transition**. From there
  `continuum icp ready <transition>` names each act and who performs it
  (`continuum` skill §1b): approval (`icp approve --as <principal>`) is the
  person's act, never yours; `icp materialize --analysis` shows the result for
  inspection before it.

## The refusals

**Read the refusals rather than working around them.** An `unknown` gap blocks
acceptance until a human disposes of it (`--gap <id>=recovered|accepted|defer:<why>`)
— never dispose on the user's behalf. A dirty tree is refused unless
`--allow-dirty`. **Do not argue from tooling**: a guard or CI gate that demands
`continuum/model/` presumes an acceptance this repository has not made; a
recovery-only repository failing it is a misconfiguration of the check, and
the acceptance decision stays untouched by it.

## Once a model is accepted

Once a model **is** accepted, offer **the CI gate** — `continuum ci setup` writes the workflow when it is
absent and says which settings are still missing (`--dry-run` first) — and **closing the discovery
loop**: a note in the target's `CLAUDE.md` naming the `continuum` MCP server
and the `understand-architecture`, `change-architecture` and
`recover-architecture` skills, so later sessions read the model instead of
re-deriving it from code.
