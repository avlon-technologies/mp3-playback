# Continuum Diagram — local execution

Reference for the `continuum-diagram` skill. Load it only when the MCP server is unavailable and a `continuum-diagram` checkout is present.

## Local execution

If the MCP server is unavailable and a `continuum-diagram` checkout is present, the local flow counts as available (the availability gate in SKILL.md). Run it from that checkout's `tools` folder:

```bash
node diagram.mjs request (--snapshot <dir> | --model <checkout>) --question "..." --audience "..." --out runs/<name>
node diagram.mjs revise --out runs/<name> --review notes.md
node diagram.mjs render --out runs/<name>
node diagram.mjs correct --out runs/<name> --defects defects.md
```

Use the checkout's current CLI help as authority for syntax. Options it no longer accepts are refused by name (MIGRATION.md).

Do not call nonexistent tools, fabricate signed artifact URLs, or state that future BDL/GitHub knowledge integrations are already deployed.
