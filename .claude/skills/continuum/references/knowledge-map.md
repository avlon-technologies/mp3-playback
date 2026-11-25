# Continuum: which document answers which question

Part of the `continuum` skill ([index](../SKILL.md)), §2. Loaded when you need
to know which document owns a kind of question before retrieving it.

## Who answers what

```
continuum://agent/reasoning HOW to reason with Continuum — the contract
the specification suite     WHAT is true                 — retrieved, never recalled
the MCP tools               WHAT is mechanically established
the `continuum` skill       WHICH workflow, WHICH evidence, in WHICH order
you                         the architecture reasoning, and the judgment
```

## Which document

**You do not remember Continuum accurately enough.** Over a hundred documents
and their sections sit behind one tool, and a section costs a few hundred tokens.
Recalling a rule you could have fetched is the commonest way to be
confidently wrong.

| Question about | Retrieve |
|---|---|
| a relationship, containment, what a concept means | METAMODEL — §4–§6 for the taxonomy, containment and relationship legality |
| `.adl` syntax, how to spell a construct | SYNTAX, or `continuum://spec/grammar/adl-source` |
| a type expression, a constraint | TYPE-SYSTEM |
| what an expression computes, a literal's canonical form | EXPRESSION-SEMANTICS |
| workflow execution, joins, settlement, decisions | WORKFLOW-SEMANTICS |
| authoring an `.adl-change` | `continuum://spec/change-source` + `continuum://examples/architecture-change/README.md` |
| the JSON surface | SERIALIZATION |
| why Continuum behaves this way | SEMANTIC-LAWS, VISION, or the owning ADR |
| an idiom you have not written before | a worked example (`continuum://examples/index`) |
| a diagnostic id | `continuum_diagnostics` — the `continuum` skill §4 |

Answering a language question from memory when a tool was available is a
defect, not a shortcut: "I retrieved METAMODEL §6.3 and it says X" is the
shape to aim for.

Retrieve with `continuum_knowledge` (`search`, then `read` the section, or
`index` for the catalogue) as the `continuum` skill §2 gives it. Read the
**cheapest sufficient** thing: search → the section → a worked example → the
whole document only if the question turns on it.
