# Implement against the architecture: declaring and verifying a claim

Part of the `implement-against-architecture` skill ([index](../SKILL.md)). Load it at §7a step 2, when a clause in scope has no evidence and you are about to declare a claim and write its verifier. It is enough to write both without reading the CLI's or the SDK's source. When a claim is the wrong tool, [adopt-and-verify.md](adopt-and-verify.md) says what to commit instead.

A claim says that the implementation meets one clause of one model element. You write the **declaration** (what is claimed, and the checks with their expected values) and a **verifier** (it runs the real code and records the values it **observed**). `continuum conformance check` runs the verifier, and the Host compares the values with your criteria and assigns the verdict and the level. Nothing you write states a pass, a verdict or a level, and a result that tries to is refused.

## 1. Claim, or `NOT-REQUIRED.json`?

- **Declare a claim** for a requirement or rule clause that no executed acceptance scenario or pinned test establishes, and that you can observe by running the code.
- **Commit `NOT-REQUIRED.json` instead** when every in-scope obligation is already established by scenarios or tests and a claim would add nothing. Never declare a weak claim just to close the gap. The file, its rules and how it is reported are in [adopt-and-verify.md](adopt-and-verify.md) §7a. It cannot sit beside any `*.verification.json`.
- **Neither** when you cannot observe the clause. Report the clause and the missing observation (§7a step 2).

## 2. The files

| File | Who writes it | What reads it |
|---|---|---|
| `<intent>/verification/<name>.verification.json`, the declaration. `<intent>` is the package's intent folder, which is the package folder unless `architecture-package.json` names another, so usually `continuum/verification/` | you | the CLI reads every `*.verification.json` under that folder **from git at the baseline**: commit it, or use `--worktree` |
| its `attestation` member, the claim specification (`continuum-claim-spec/0`, rubric `continuum-claim-rubric/4`) | you | the Host. The CLI relays it unread |
| the verifier, at the declaration's `run.module`, for example `continuum/verifiers/<name>.mjs` | you | the CLI runs it |
| `continuum/verifiers/vendor/result-writer.mjs`, a copy of this skill's `assets/result-writer.mjs` | copied byte for byte, never edited | your verifier imports it |
| `continuum/challenges/<fault>.patch`, a controlled fault for L3 | `git diff`, committed, LF line endings | the CLI applies it to a scratch copy |
| `result.json` at `${RESULT}` (`continuum-verification-result/0`, with a `continuum-claim-observation/0`) | the result writer | the CLI checks its shape and identity, and the Host judges the observation |

**How the CLI runs a verifier.** For each declaration it checks out the baseline and runs `node <run.module> <run.args>`, with the baseline checkout as the working directory. It substitutes these placeholders in `run.args`, and any other `${NAME}` is refused:

| Placeholder | Value |
|---|---|
| `${IMPLEMENTATION}` | the checkout of the assessed commit, or of a fault variant. Load the application from here |
| `${RESULT}` | the file to write, in a fresh empty directory |
| `${OUT}` | that directory, for evidence files. It is copied to `<out>/report/verification/<name>/` |
| `${COMMIT}`, `${TREE}`, `${ATTESTATION}`, `${CHANGE_STATE}` | the assessed revision and model state. The result must echo them, and the writer does |

- **Imports.** A verifier may import only `node:` built-ins and files under the baseline checkout, the implementation checkout and `$CONTINUUM_ENGINE`. The baseline checkout is not installed, so a bare package import fails. Import the vendored writer by relative path, and the application from `${IMPLEMENTATION}`.
- **Exit and time.** The verifier must exit 0 and write `${RESULT}` within 10 minutes, or the run is `ERROR`, which is never a finding about the code. A run that fails to execute is run once more, alone. A valid result is never re-run, whatever it says.
- **Faults and names.** Each `deliberate-fault` challenge adds a run against a scratch copy of the commit with the patch applied at the repository root. `name` must be unique in the package.

## 3. The declaration

The outer document (`"continuum-verification": "continuum-verification/0"`) has:

- `name`, a slug (lower-case letters, digits and dashes), and an optional prose `expectation`;
- `verifies`, the qualified names the claim bears on, such as `"::Shop.Booking.OneOrderPerSeat"`, built from the containers that enclose the element's declaration in the `.adl` source;
- `run.module`, a repository-relative path with no `..`, and `run.args`, all seven flags exactly as in the example;
- `attestation`, the specification:

| Member | Required | Rule |
|---|---|---|
| `profile`, `id`, `version` | yes | `"continuum-claim-spec/0"`. `id` is a slug. Raise `version` whenever a check, a criterion or the scope changes, because an observation made under another version is stale |
| `rubric` | name it | `"continuum-claim-rubric/4"`, the one rubric (omitted means `/4`). `/3` is retired (§7) |
| `claim` | yes | `{ language, kind, element, clause? }`: the form, from §4 |
| `boundary` | yes | `{ statement, excludes?: [{ what, why }] }`. The level holds inside it only |
| `scope` | yes | `{ discovery, concurrency: true\|false, concurrencyStatement? }`. Give the reason when `concurrency` is false |
| `polarities.notApplicable` | optional | `[{ polarity, why }]`, behavioural claims only |
| `assumptions` | optional | `[{ id, statement }]` |
| `checks` | at least one | `{ id, kind, method, qualifies, statement, criterion }`, ids unique |
| `violations` | at least one | `[{ class, statement }]`, classes unique slugs, including every required class (§4) |
| `challenges` | for L3 | `{ id, kind: "deliberate-fault", class, statement, change: { patch, digest, files }, expect: { check, path \| pathPrefix, reason } }` |

**A check.**

- `kind` is `case` (an executed example), `scope` (discovers the in-scope paths), `structural`, `enforcement` or `rule-correspondence`.
- `method` must start with `static-`, `executed-` or `formal-` (`executed-http-request`, `static-lexical`). The prefix alone decides its class.
- `qualifies`: `["L1","L2"]` for a case, `["L2"]` for a scope check, `[]` for a control. `criterion`: `equals: { <key>: <expected> }`, or `{ "scopeComplete": true }` for a scope check.
- A case needs `polarity`: `allowed`, `rejected` or `boundary`. A `rejected` case needs `control`, the id of an allowed case, and counts only when that control passed on the **same path**.

**A challenge.** `change.digest` is `sha256:` plus the sha256 of the committed patch bytes, and `change.files` is exactly the set of files the patch changes. `expect.check` is a `case` or `structural` check. `expect.reason` is a fragment of the counterexample text, which words each differing key as `<key> is <observed>, expected <expected>`. `class` is one of the declared `violations`.

## 4. The claim forms

| `language/kind` | `element` | `clause` | Always required for L3 | Also required |
|---|---|---|---|---|
| `adl/requirement` | the Requirement's id | required: quoted from its **`statement`** | `requirement-bypass` | `boundary-shift`, `concurrent-race` (below) |
| `adl/business-rule` | the BusinessRule's id | required: quoted from its statement | `rule-bypass` | the same two |
| `adl/resource-writers` | the Resource's id | none | `undeclared-writer` | `concurrent-race` only |
| `bdl/business-rule` | the BDL rule's id | none | `rule-bypass` | the same two |
| `bdl/state-model` | the BDL state model's id | none | `undeclared-transition` | the same two |

`boundary-shift` is required unless `polarities.notApplicable` excludes `boundary`. `concurrent-race` is required when `scope.concurrency` is `true`. Either exclusion is shown beside the level as a material exclusion, with your reason. A specification cannot waive a required class. It can only narrow the scope that requires it.

- **`adl/requirement`.**
  - Copy the clause character for character from the requirement's compiled `statement` attribute. Never take it from `desc`, which is never read. A requirement with no `statement` is refused with "declare a statement".
  - A clause equal to the whole statement, ignoring surrounding white space, is a claim about the whole obligation. A shorter clause is a scoped part: it keeps its own level and never levels the whole requirement.
  - The judgment names the carriers, the sources of the model's `verifies` relationships to the requirement, as "verified by …".
  - A `requirement-bypass` fault makes the code stop meeting the quoted obligation on an in-scope path while still compiling and running.
- **`adl/business-rule`.** Quote a clause of the rule's statement. It may be the whole statement or a part of it. The judgment names the services the model declares as applying it.
- **`adl/resource-writers`.** The structural kind: static checks are direct (§5), and `polarities` is refused. Use `structural` checks with `criterion: { "writersWithinDeclared": true }`, each observing `{ store, writer: { service } }`: `store` is the Resource's qualified name as the judgment's `claim.name` prints it, `service` the writing Service's qualified name.
- **`bdl/business-rule`.** Use `equals`, or a model criterion: `modelCondition` (observe `modelCondition`, the condition expression verified), `modelPreconditions` (observe that list), or `modelPerformers` (observe `admittedRoles`; it needs `scope.actorRoles: { <BDL actor>: <role the code checks> }`).
- **`bdl/state-model`.** Use `admittedTransition`, with `scope.valueMapping: { <stored value>: <BDL state> }`. Observe `{ from, to }` for a change, `{ creates: true, to }` for a new record, or `{ from: null, to }` for a write that does not constrain the prior state.

## 5. What each level needs

A check counts only when it is bound to the assessed commit, tree, model and `id@version`, ran to completion, does not conflict with another result for the same check, path and inputs, and its control (if any) passed on the same path.

- **L1, Supported.** At least one counted, passing, L1-qualifying `case`, `structural` or `enforcement` check, on a named `path`. Any method counts.
- **L2, Verified in scope.** All of the following:
  - [ ] one `scope` check, recorded once, that returns `{ method, discovered: [paths], unresolved: [] }` with at least one path;
  - [ ] **every** discovered path checked by a counted, passing, L2-qualifying `case` or `structural` check of a **direct** method. A direct method is `executed-` or `formal-`, and `static-` also counts for `adl/resource-writers`. Spell each case's `path` exactly as the scope check discovered it;
  - [ ] for a behavioural claim (every kind except resource-writers), at least one passing allowed, rejected (with its control) and boundary case, or that polarity in `notApplicable` with the reason.

  Static evidence counts at L1 only for a behavioural claim, never at L2. A path that any case or structural check failed on is not checked.
- **L3, Violation-sensitive.** L2, and for **every required and every declared** violation class, a deliberate fault with these properties:
  - [ ] it is detected at the variant by its `expect.check`, on `expect.path`, with `expect.reason` in the counterexample;
  - [ ] the detecting check is L2-qualifying, uses a direct method, and **passed** on that path at the evaluated commit (pass → fail).

  L3 is re-earned at every commit.

**`reached` and `covers`.** A path counts as checked when it is the result's own `path`, or when it is listed in `reached`, the paths the run was observed to execute. `covers` is a declaration: it is shown as `declaredOnly` and never counts.

## 6. The verifier, with the kit result writer

1. Copy `assets/result-writer.mjs` from this skill to `continuum/verifiers/vendor/result-writer.mjs` and commit it. It needs Node 22.3 or later and no npm dependency. Never edit it: it is generated from the SDK's own result contract.
2. Call `createResultWriter({ declaration, sources: [import.meta.url], modelSource })`. It reads the CLI's flags from `process.argv`, and throws when the declaration is not one the CLI reads or carries no claim. `w.implementation` is the checkout to load the code from.
3. For each declared check, on each path it runs on, record one outcome:
   - `w.completed(id, scope, observed)` when the check ran, whatever it saw. Wrong values are a counterexample, which is the finding.
   - `w.error(id, scope, detail)` or `w.timeout(id, scope, detail)` when the check could not run.
   - `w.skipped(id, scope, reason)` when you deliberately did not run it.

   `scope` is `{ path, reached?, covers?, closes?, inputs? }`. Return every key that `equals` expects, with `null` for nothing, and observe the answer **and** the stored state. When the application throws where the rule says it should refuse, that is an observation: return it as a value.
4. Call `w.write()`. It validates the result against the rules the CLI applies, then writes `${RESULT}`. Optional members: `w.environment({...})`, `w.attach(name, content)` for evidence files, `w.outOfBoundary({ path, observed })`, and `w.failed(reason)` for a failure outside any check.

**The example**, the SDK's own minimal claim, "a seat is reserved by at most one order". The application `app/seats.mjs` exports `createSeatMap()`, whose `reserve(seat, order)` refuses a held seat with `{ ok: false, reason: 'seat already reserved' }`. The declaration is `continuum/verification/one-order-per-seat.verification.json`:

```json
{
  "continuum-verification": "continuum-verification/0",
  "name": "one-order-per-seat",
  "verifies": ["::Shop.Booking.OneOrderPerSeat"],
  "expectation": "A seat is reserved by at most one order. One clause of the rule, not the whole rule.",
  "run": {
    "module": "continuum/verifiers/one-order-per-seat.mjs",
    "args": ["--implementation", "${IMPLEMENTATION}", "--result", "${RESULT}", "--out", "${OUT}", "--commit", "${COMMIT}",
             "--tree", "${TREE}", "--attestation", "${ATTESTATION}", "--change-state", "${CHANGE_STATE}"]
  },
  "attestation": {
    "profile": "continuum-claim-spec/0",
    "id": "one-order-per-seat",
    "version": "1",
    "rubric": "continuum-claim-rubric/4",
    "claim": { "language": "adl", "kind": "business-rule", "element": "00000000-0000-4000-8000-000000000001",
               "clause": "a seat is reserved by at most one order" },
    "boundary": {
      "statement": "Reservations made through the seat map's reserve function, one after another in one process.",
      "excludes": [{ "what": "releasing a seat", "why": "the clause is about reserving; release has its own rule" }]
    },
    "scope": {
      "discovery": "Lex app/seats.mjs for every function that writes the held map; each is an entry point.",
      "concurrency": false,
      "concurrencyStatement": "The seat map is an in-process object with synchronous methods; nothing interleaves inside reserve."
    },
    "polarities": { "notApplicable": [{ "polarity": "boundary", "why": "the clause states no threshold: a seat is held or it is not" }] },
    "assumptions": [{ "id": "A1-fresh-map", "statement": "Each check starts from a new, empty seat map." }],
    "checks": [
      { "id": "reserve-scope", "kind": "scope", "method": "static-lexical", "qualifies": ["L2"],
        "statement": "every function that writes the held map is known, and nothing is unresolved",
        "criterion": { "scopeComplete": true } },
      { "id": "first-order-reserves", "kind": "case", "method": "executed-function-call", "polarity": "allowed", "qualifies": ["L1", "L2"],
        "statement": "the first order to reserve a free seat is accepted and is stored as its holder",
        "criterion": { "equals": { "accepted": true, "storedHolder": "order-1" } } },
      { "id": "second-order-refused", "kind": "case", "method": "executed-function-call", "polarity": "rejected",
        "control": "first-order-reserves", "qualifies": ["L1", "L2"],
        "statement": "a second order for the same seat is refused, and the stored holder is still the first order",
        "criterion": { "equals": { "accepted": false, "refusal": "seat already reserved", "storedHolder": "order-1" } } }
    ],
    "violations": [{ "class": "rule-bypass", "statement": "a second order replaces or joins the first as the seat's holder" }],
    "challenges": [
      { "id": "second-order-takes-the-seat", "kind": "deliberate-fault", "class": "rule-bypass",
        "statement": "reserve no longer refuses a held seat, so a second order replaces the first as its holder. Applied only to a scratch copy of the assessed commit.",
        "change": { "patch": "continuum/challenges/second-order-takes-the-seat.patch",
                    "digest": "sha256:8006a81612a845499c9dd9caed73e7aa3c5ac176facb9a376801e9e5b4bb8c40", "files": ["app/seats.mjs"] },
        "expect": { "check": "second-order-refused", "path": "app/seats.mjs#reserve", "reason": "accepted is true, expected false" } }
    ]
  }
}
```

The patch is `git diff -- app/seats.mjs` after deleting the `if (held.has(seat)) …` line. The verifier is `continuum/verifiers/one-order-per-seat.mjs`:

```js
// Claim verifier for one-order-per-seat. It reports VALUES; the Host judges them.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createResultWriter } from './vendor/result-writer.mjs';

const w = createResultWriter({
  declaration: new URL('../verification/one-order-per-seat.verification.json', import.meta.url),
  sources: [import.meta.url],
  modelSource: 'continuum/model/shop.adl',
});

// Run one declared check: a returned object is what it observed; a throw means it could not run.
async function check(id, scope, body) {
  try { w.completed(id, scope, await body()); } catch (e) { w.error(id, scope, String(e?.stack ?? e)); }
}

// the REAL code, loaded from the implementation under assessment (or the faulted copy)
const { createSeatMap } = await import(pathToFileURL(join(w.implementation, 'app/seats.mjs')).href);
const ENTRY = 'app/seats.mjs#reserve';

// scope: every function that writes the held map, found by reading the source; nothing assumed
await check('reserve-scope', { path: 'app/**' }, () => {
  const source = readFileSync(join(w.implementation, 'app/seats.mjs'), 'utf8');
  const fns = [...source.matchAll(/^ {4}(\w+)\([^)]*\) \{([\s\S]*?)^ {4}\}/gm)];
  const writes = /\bheld\.(set|delete|clear)\(/g;
  const inside = fns.reduce((n, m) => n + (m[2].match(writes) ?? []).length, 0);
  const outside = (source.match(writes) ?? []).length - inside;
  return {
    method: 'lexed app/seats.mjs for functions that write the held map',
    discovered: fns.filter((m) => /\bheld\.(set|delete|clear)\(/.test(m[2])).map((m) => `app/seats.mjs#${m[1]}`),
    unresolved: outside > 0 ? [{ path: 'app/seats.mjs', why: `${outside} write(s) outside a function` }] : [],
  };
});

// allowed: the first order gets the seat. Observe the answer AND the stored state.
await check('first-order-reserves', { path: ENTRY, inputs: { seat: '12A', orders: ['order-1'] } }, () => {
  const seats = createSeatMap();
  const answer = seats.reserve('12A', 'order-1');
  return { accepted: answer.ok, storedHolder: seats.holderOf('12A') };
});

// rejected: a second order for the same seat. Its control runs on the same path.
await check('second-order-refused', { path: ENTRY, inputs: { seat: '12A', orders: ['order-1', 'order-2'] } }, () => {
  const seats = createSeatMap();
  seats.reserve('12A', 'order-1');
  const answer = seats.reserve('12A', 'order-2');
  return { accepted: answer.ok, refusal: answer.reason ?? null, storedHolder: seats.holderOf('12A') };
});

// Under the CLI, --result is set. By hand, write a local copy (placeholder pins) to inspect.
console.log(`wrote ${w.write(w.resultFile ?? 'result.local.json')}`);
```

Run it by hand from the repository root with `node continuum/verifiers/one-order-per-seat.mjs --implementation .`. Read the local result's `attestation.results`, then delete the file. Do not commit it, and never reuse a result file.

**The same claim for a requirement.** Set `claim` to `{ "language": "adl", "kind": "requirement", "element": "<the Requirement's id>", "clause": "<quoted from its statement>" }`, name the requirement in `verifies`, and make the violation class and the challenge's `class` `requirement-bypass`. Nothing else changes. Both forms were checked against the SDK's validity rules and Platform's `specProblems`, and judged by Platform's judge against a model stating the clause: `MATCH L2`, then `L3` once the fault was evaluated.

## 7. Run it and read the answer

- **During development:** `continuum conformance check <pkg> --worktree --json`, where `<pkg>` is the package folder, for example `continuum`. It snapshots the working tree as a commit, so uncommitted declarations count.
- **At the end:** commit everything, then run `continuum conformance check <pkg> --commit <sha> --json`.

In the JSON output:

- **`assessment.status`.** `CONFORMS` (exit 0), `INCOMPLETE` (0), `CONTRADICTED` (1) or `ERROR` (3). An unmet `--require` exits 4. Completion requires `CONFORMS` and L1 or higher for every clause in scope (§7a step 3).
- **`assessment.claims[]`**, one entry per claim:
  - `verdict`: `MATCH`, `UNVERIFIED` (L0, nothing counted), `MISMATCH`, `CONFLICT` or `NOT_EVALUATED`; `level`: `L0` to `L3`, or `null`;
  - `levelWithheld`: `contradicted` when a counterexample stands (see `counterexamples`), or `not-judged` (see `reasons`);
  - `evidenceState.state`: `observed`, `missing`, `stale`, `runner-unavailable` or `runner-failed`;
  - `next.missing`: what the next level still lacks. Act on it before guessing.
- **`reason: "rubric-retired"` with `next.action: "migrate-rubric"`.** The specification names `/3`, so it is not judged and the assessment stays `INCOMPLETE`. Change `rubric` to `continuum-claim-rubric/4` and re-run. Nothing else changes.
- **`assessment.gaps`**, kind `no-observation`, by `reason`: `missing` (no check recorded), `skipped` (every check skipped), `not-judged` (none completed), `stale` (bound to another revision or specification version), `empty` (an observation with no results).
- **Files.** Each run's files are under `<out>/report/verification/<name>/`, and retries are in `execution.retries`.

## 8. Common refusals

| You see | It means | Fix |
|---|---|---|
| `method … must start with static-, executed- or formal-` | the method is free text | prefix it with how the check observes |
| `a rejected case needs a control` / `polarity must be one of …` | a case lacks its control or polarity | name the allowed case on the same path; add the polarity |
| `unknown placeholder(s)` / `a scope check must use criterion scopeComplete` | as it says | only the seven placeholders; `{ "scopeComplete": true }` |
| `violations must declare …` / `class must name one of the declared violation classes` | no classes, or a fault of an undeclared class | declare it under `violations` |
| `change { patch, digest, files } …` | the fault is not exact | commit the patch, hash its committed bytes, list exactly the changed files |
| `rubric-retired` | the specification names `/3` | `migrate-rubric` (§7) |
| `NOT_EVALUATED`: `… is not an element of the compiled model` / `is a X, not a Requirement` | wrong id or wrong kind | copy the id from the `.adl` source |
| `NOT_EVALUATED`: `does not contain the clause` | the clause is not an exact, case-sensitive substring of the statement | copy it again, from `statement` |
| `NOT_EVALUATED`: `has no compiled statement` | the requirement has no `statement` | the model needs one: a model change (§8 of the skill) |
| `ERROR`, `the verifier did not complete` / `wrote no result` | it threw outside a check, failed an import, or exited non-zero | run it by hand and read the error; import only by relative path |
| `ERROR`, `the result does not meet continuum-verification-result/0` | a hand-written result, or the wrong pins | write it with the result writer |
| `check "<id>" is not declared` | the verifier recorded an undeclared id | declare it, or correct the id |
| `INCOMPLETE`, claim `L0` / `UNVERIFIED` | no usable observation | read the `no-observation` reason (§7) |
| `L1`, scope established | a discovered path has no passing direct case | run a case on each discovered path, spelled the same, or report `reached` |
| `L2`, not `L3`; `next` names a class | a required or declared class has no detected fault | add the fault; check `expect.reason` against the variant's counterexample text |
| `CONTRADICTED`, and the code is right | the expectation or the observation is wrong (`1` is not `"1"`, `null` is not a missing key) | fix it, and raise `version` |
