# Development package: delivering

Part of the `development-package` skill ([index](../SKILL.md)). Load it before handing the package off, exporting it, or pushing it for diagrams. Section numbers are the skill's own, so a cross-reference such as §5a means the same here and there.

## 6. Deliver

- **the export, when the package leaves the repository**: `continuum
  package export <dir> --out <dir>` — exactly the inventory, never the
  workspace (`gaps/`, ledger, `transitions/`, pins); refused unless the
  source checks; verified on its own with the same attestation and
  changeState. The receiver needs only the `continuum` CLI: `package
  check`, `package build`, `package run` on the export alone;
- the package directory and `PACKAGE.json` — a successful `build` is a
  generated package, not a verified implementation or an approval; without a
  toolchain, label everything **UNCOMPILED**;
- the attestation and changeState, the environment, the scenario count
  and execution result, the warnings explained;
- the obligations the implementer's work is expected to satisfy — each
  carried warning and `UNKNOWN` with its reason. Say plainly that the model
  digest establishes nothing about an implementation that does not yet exist;
- the behavioural projection, read before handing off — `BEHAVIOUR.md`,
  or `continuum preview <dir>` (or `<dir>/development-package.json`) for a
  state not yet built (and
  `--change <file>` for a proposed change): walk the owner through the
  order the model establishes, the steps it leaves unordered (their
  concurrency is an implementation policy to record, never architecture)
  and each underspecified-causality finding, which is either declared
  now or recorded as a gap — "valid, but not how I want it to behave"
  is decided here, before implementation cost;
- what the package deliberately leaves to the implementation
  (policies the model does not declare) and the gap protocol the
  contract prescribes (`continuum/gaps/<date>-<slug>.md`, then an
  `.adl-change` pinned to this changeState);
- assumptions and open questions — outside every artifact;
- **diagrams, when asked for** ("a development-ready architecture and its
  component and workflow diagrams"): load `continuum-diagram`, which first
  establishes that this session can draw; then `continuum diagram push <package dir>`
  pins the built package in Continuum Diagram straight from disk — the
  semantic manifest `PACKAGE.json` names, the BDL beside it, and every
  binding document and vocabulary `PACKAGE.json` lists — and checks the
  attestation Diagram pinned against this compile. Then follow
  `continuum-diagram` with its `snapshotId`, once per diagram. Do not read the
  package into your context to import it. Report the snapshot, the
  attestation match, and what was pinned (BDL compiled and pinned is **not**
  BDL-to-ADL realization; bindings are declared, not corroborated).
