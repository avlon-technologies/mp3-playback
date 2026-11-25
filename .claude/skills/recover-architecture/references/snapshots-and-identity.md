# Recover architecture: other snapshots, and identity continuity

Part of the `recover-architecture` skill ([index](../SKILL.md)), §1, §3 and
§4. Loaded before recovering a git ref or a PR rather than the checkout, and
before judging whether a recovered element continues a prior id (a split, a
merge, a re-platforming, or any doubtful case).

## Other snapshots, without disturbing the checkout (§1)

**A ref**:
`git -C <target> worktree add --detach <scratch>/snap <ref>`, removed when done.
**A PR**: fetch `pull/<N>/head`; head is that ref, base is
`git merge-base <default-branch> pr/<N>`, each in its own worktree; recover
both, then hand to `change-architecture` §5 — the verified
`architecture-change/1` ChangeSet between the two states is the PR's
architectural delta, and §3's continuity is what makes a rename a rename.

In PR mode, author the head side by editing a copy of the base side (§4).

## Identity continuity — the judgment the tools cannot make (§3)

Element ids are the architecture's stable identity; churn them and every later
comparison degrades into remove-and-add noise. **The committed
`continuum/recovery/` session is the lineage carrier**: `continuum recovery
resume` reopens it and the prior ids carry — delete it and the next recovery
mints fresh ids.

Reuse a prior id where repository evidence says it is the same entity; mint the
rest with `continuum_mint_ids` in one batch (`recover inspect` reports how many
carried). Judge from evidence — same responsibility, endpoints, store — **never
from name equality**. Never derive an id from a name; never reuse a removed one.

| Repository evidence | Verdict |
|---|---|
| renamed or moved, responsibilities unchanged | same entity — **keep the id**; the rename *is* the change |
| a store re-platformed, same role | same entity — **keep the id** |
| one element split in two | one **keeps** the id (the primary responsibility); the other is new |
| two merged | the survivor **keeps** one id; the other is **removed**, never absorbed |
| same name, different responsibility | not the same entity: remove + add, fresh id |

Where the evidence does not settle it, prefer continuity and record the doubt.

**Prefer narrow repair over regenerating the model** (§4) — a regeneration
silently reminted is this section's failure.
