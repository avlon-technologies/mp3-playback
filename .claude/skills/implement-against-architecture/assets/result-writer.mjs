// GENERATED FILE. Do not edit: it is rebuilt by `npm run build` in @avlon/continuum-conformance.
// @avlon/continuum-conformance 0.3.1: the kit result writer (continuum-architecture RESULTS.md, ruling D4).
//
// A dependency-free writer of continuum-verification-result/0 and its continuum-claim-observation/0, for an application
// verifier that does not depend on the SDK. It is the SDK's own code, not a restatement: its result-writing path is the
// one runVerifier uses, and the rules it checks a result against are the ones continuum-cli imports
// (@avlon/continuum-conformance/contract). It imports nothing; it reaches node:fs, node:path, node:crypto and node:url
// through process.getBuiltinModule (Node.js 22.3 or later). Docs: docs/kit-writer.md in the SDK package.
//
//   import { createResultWriter } from './result-writer.mjs';
//   const w = createResultWriter({ declaration: new URL('../verification/<name>.verification.json', import.meta.url),
//                                  sources: [import.meta.url], modelSource: 'continuum/model/<file>.adl' });
//   w.completed('<check id>', { path: '<path exercised>' }, { <observed key>: <observed value> });
//   w.write();   // to --result, after checking it as continuum-cli will
//
// Compiled from:
//   dist/contract.js  sha256:6f32972afdcbaf39b44245132e2dff427805ac01be88289505b75da67b0c2556
//   dist/rules.js  sha256:dbe8f482969745874d425ad3e56b052b9709daa0988e05321f11812938d96c86
//   dist/canonical-json.js  sha256:b64117479268efc047453408ce6031f56c41bf3d3b6e4b1cb6c62a2c14c4ba87
//   dist/assemble.js  sha256:43bf7d44a880240fb5d9d021525a17b159157c4a1854e8b236ce58b887e9d669
//   dist/kit-writer.js  sha256:253bd4dc01778dab3b2c302a3828807b1958b30710e8c0b183bae336039b647c

// ---- src/contract.ts ------------------------------------------------------------------------------------------------
const __contract = (() => {
const VERIFICATION_DECLARATION = 'continuum-verification/0';
const VERIFICATION_RESULT = 'continuum-verification-result/0';
const CLAIM_SPEC = 'continuum-claim-spec/0';
const CLAIM_OBSERVATION = 'continuum-claim-observation/0';
const CLAIM_RUBRIC = 'continuum-claim-rubric/4';
const RETIRED_CLAIM_RUBRICS = Object.freeze({
    'continuum-claim-rubric/3': Object.freeze({ replacedBy: CLAIM_RUBRIC, kinds: Object.freeze(['adl/business-rule', 'adl/resource-writers', 'bdl/business-rule', 'bdl/state-model']) }),
});
const PLACEHOLDERS = Object.freeze(['IMPLEMENTATION', 'RESULT', 'OUT', 'COMMIT', 'TREE', 'ATTESTATION', 'CHANGE_STATE']);
const CLAIM_KINDS = Object.freeze({ adl: ['resource-writers', 'business-rule', 'requirement'], bdl: ['business-rule', 'state-model'] });
const REQUIRED_VIOLATION_CLASSES = Object.freeze({
    'adl/resource-writers': Object.freeze(['undeclared-writer']),
    'adl/business-rule': Object.freeze(['rule-bypass']),
    'bdl/business-rule': Object.freeze(['rule-bypass']),
    'bdl/state-model': Object.freeze(['undeclared-transition']),
    'adl/requirement': Object.freeze(['requirement-bypass']),
});
const CHECK_KINDS = Object.freeze(['case', 'structural', 'scope', 'enforcement', 'rule-correspondence']);
const CASE_POLARITIES = Object.freeze(['allowed', 'rejected', 'boundary']);
const METHOD_PREFIXES = Object.freeze(['static-', 'executed-', 'formal-']);
const CRITERIA = Object.freeze(['equals', 'writersWithinDeclared', 'scopeComplete', 'appliesToScope', 'modelCondition', 'modelPerformers', 'modelPreconditions', 'admittedTransition']);
const QUALIFYING_LEVELS = Object.freeze(['L1', 'L2', 'L3']);
const CHALLENGE_KINDS = Object.freeze(['deliberate-fault', 'independent-method']);
const RAN_STATES = Object.freeze(['completed', 'error', 'timeout', 'skipped']);
const CODE_OUTCOMES = Object.freeze(['VERIFIED', 'VIOLATED', 'UNVERIFIED', 'ERROR']);
return Object.freeze({ VERIFICATION_DECLARATION, VERIFICATION_RESULT, CLAIM_SPEC, CLAIM_OBSERVATION, CLAIM_RUBRIC, RETIRED_CLAIM_RUBRICS, PLACEHOLDERS, CLAIM_KINDS, REQUIRED_VIOLATION_CLASSES, CHECK_KINDS, CASE_POLARITIES, METHOD_PREFIXES, CRITERIA, QUALIFYING_LEVELS, CHALLENGE_KINDS, RAN_STATES, CODE_OUTCOMES });
})();

// ---- src/rules.ts ---------------------------------------------------------------------------------------------------
const __rules = (() => {
const { CLAIM_SPEC, CODE_OUTCOMES, PLACEHOLDERS, VERIFICATION_DECLARATION, VERIFICATION_RESULT } = __contract;
const FINDING_CODES = Object.freeze([
    'declaration/profile', 'declaration/name', 'declaration/verifies', 'declaration/run-module', 'declaration/run-args',
    'declaration/placeholder', 'declaration/attestation-profile',
    'result/profile', 'result/verifier', 'result/model', 'result/model-attestation', 'result/model-change-state',
    'result/model-elements', 'result/implementation', 'result/commit', 'result/tree', 'result/expectation', 'result/method',
    'result/evidence', 'result/coverage', 'result/outcome', 'result/verified-nothing-executed',
    'result/verified-nothing-covered', 'result/semantic-gaps',
]);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const obj = (v) => (isObj(v) ? v : {});
const str = (v) => typeof v === 'string' && v.length > 0;
const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const insideRepository = (p) => typeof p === 'string' && p.length > 0 && !/^([\\/]|[A-Za-z]:)/.test(p) && !p.split(/[\\/]/).some((s) => s === '..' || s === '');
const declarationCarriesClaim = (d) => isObj(d) && isObj(d.attestation) && d.attestation.profile === CLAIM_SPEC;
function declarationFindings(d) {
    const f = [];
    const doc = obj(d);
    const run = obj(doc.run);
    if (doc['continuum-verification'] !== VERIFICATION_DECLARATION)
        f.push({ code: 'declaration/profile', pointer: '/continuum-verification', message: `not ${VERIFICATION_DECLARATION}`, got: doc['continuum-verification'], want: VERIFICATION_DECLARATION });
    if (typeof doc.name !== 'string' || !SLUG.test(doc.name))
        f.push({ code: 'declaration/name', pointer: '/name', message: 'name must be lower-case letters, digits and dashes', got: doc.name });
    if (!Array.isArray(doc.verifies) || !doc.verifies.every((v) => typeof v === 'string' && v))
        f.push({ code: 'declaration/verifies', pointer: '/verifies', message: 'verifies must list the commitments (decision id, requirement or business-rule name, or a model element name) it bears on' });
    if (!insideRepository(run.module))
        f.push({ code: 'declaration/run-module', pointer: '/run/module', message: 'run.module must be a repository-relative path inside the repository', got: run.module });
    if (run.args !== undefined && !(Array.isArray(run.args) && run.args.every((a) => typeof a === 'string')))
        f.push({ code: 'declaration/run-args', pointer: '/run/args', message: 'run.args must be strings' });
    const known = PLACEHOLDERS;
    const unknown = [...new Set((JSON.stringify(run.args ?? []).match(/\$\{(\w+)\}/g) ?? []).map((m) => m.slice(2, -1)).filter((n) => !known.includes(n)))];
    if (unknown.length)
        f.push({ code: 'declaration/placeholder', pointer: '/run/args', message: `unknown placeholder(s) ${unknown.join(', ')}; known: ${PLACEHOLDERS.join(', ')}`, unknown });
    if (doc.attestation !== undefined && obj(doc.attestation).profile !== CLAIM_SPEC)
        f.push({ code: 'declaration/attestation-profile', pointer: '/attestation', message: `attestation, when present, must be a ${CLAIM_SPEC} specification`, got: obj(doc.attestation).profile, want: CLAIM_SPEC });
    return f;
}
function resultFindings(r, pins = {}, options = {}) {
    const f = [];
    const doc = obj(r);
    if (doc.profile !== VERIFICATION_RESULT)
        return [{ code: 'result/profile', pointer: '/profile', message: `not ${VERIFICATION_RESULT}`, got: doc.profile, want: VERIFICATION_RESULT }];
    const verifier = obj(doc.verifier);
    const model = obj(doc.model);
    const impl = obj(doc.implementation);
    const expectation = obj(doc.expectation);
    const coverage = obj(doc.coverage);
    const levels = obj(doc.levels);
    if (!str(verifier.name) || !str(verifier.version) || !str(verifier.digest))
        f.push({ code: 'result/verifier', pointer: '/verifier', message: 'verifier { name, version, digest } is incomplete' });
    if (!str(model.attestation) || !str(model.changeState))
        f.push({ code: 'result/model', pointer: '/model', message: 'model { attestation, changeState } is missing' });
    else {
        if (pins.attestation && model.attestation !== pins.attestation)
            f.push({ code: 'result/model-attestation', pointer: '/model/attestation', message: `the result is about model ${model.attestation}, not the baseline's ${pins.attestation}`, got: model.attestation, want: pins.attestation });
        if (pins.changeState && model.changeState !== pins.changeState)
            f.push({ code: 'result/model-change-state', pointer: '/model/changeState', message: `the result is about change-state ${model.changeState}, not the baseline's ${pins.changeState}`, got: model.changeState, want: pins.changeState });
    }
    if (!Array.isArray(model.elements) || !model.elements.length || !model.elements.every((e) => str(obj(e).id) && str(obj(e).name) && str(obj(e).kind)))
        f.push({ code: 'result/model-elements', pointer: '/model/elements', message: 'model.elements must name at least one element { id, name, kind }' });
    const bound = (k) => options.requireIdentity === true || Boolean(pins[k]);
    if (!bound('commit') && !bound('tree') && (!str(impl.commit) || !str(impl.tree)))
        f.push({ code: 'result/implementation', pointer: '/implementation', message: 'implementation { commit, tree } is missing' });
    else {
        const none = (v) => String(v ?? '(none)');
        if (bound('commit') ? impl.commit !== pins.commit : !str(impl.commit))
            f.push({ code: 'result/commit', pointer: '/implementation/commit', message: `the result is about implementation ${none(impl.commit)}, not ${pins.commit}`, got: impl.commit, want: pins.commit });
        if (bound('tree') ? impl.tree !== pins.tree : !str(impl.tree))
            f.push({ code: 'result/tree', pointer: '/implementation/tree', message: `the result is about tree ${none(impl.tree)}, not ${pins.tree}`, got: impl.tree, want: pins.tree });
    }
    if (!str(expectation.statement) || !str(expectation.source))
        f.push({ code: 'result/expectation', pointer: '/expectation', message: 'expectation { statement, source } is missing' });
    if (!str(doc.method))
        f.push({ code: 'result/method', pointer: '/method', message: 'method is missing' });
    if (!Array.isArray(doc.evidence) || !doc.evidence.every((e) => str(obj(e).ref)))
        f.push({ code: 'result/evidence', pointer: '/evidence', message: 'evidence must be a list of { ref }' });
    if (typeof coverage.executed !== 'number' || !Array.isArray(coverage.covered) || !Array.isArray(coverage.uncovered))
        f.push({ code: 'result/coverage', pointer: '/coverage', message: 'coverage { executed, covered, uncovered } is missing' });
    const outcomes = CODE_OUTCOMES;
    for (const level of ['code', 'deployment']) {
        const got = obj(levels[level]).outcome;
        if (!outcomes.includes(got))
            f.push({ code: 'result/outcome', pointer: `/levels/${level}/outcome`, message: `levels.${level}.outcome must be one of ${CODE_OUTCOMES.join(' | ')}`, got, level });
    }
    if (obj(levels.code).outcome === 'VERIFIED') {
        if (!(coverage.executed > 0))
            f.push({ code: 'result/verified-nothing-executed', pointer: '/levels/code/outcome', message: 'VERIFIED with zero executed checks' });
        if (!(Array.isArray(coverage.covered) ? coverage.covered.length : coverage.covered?.length))
            f.push({ code: 'result/verified-nothing-covered', pointer: '/levels/code/outcome', message: 'VERIFIED with nothing declared as covered' });
    }
    if (doc.semanticGaps !== undefined && !(Array.isArray(doc.semanticGaps) && doc.semanticGaps.every(str)))
        f.push({ code: 'result/semantic-gaps', pointer: '/semanticGaps', message: 'semanticGaps must be strings' });
    return f;
}
return Object.freeze({ FINDING_CODES, insideRepository, declarationCarriesClaim, declarationFindings, resultFindings });
})();

// ---- src/canonical-json.ts ------------------------------------------------------------------------------------------
const __canonical_json = (() => {
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
function canonical(v) {
    if (Array.isArray(v))
        return `[${v.map(canonical).join(',')}]`;
    if (isObj(v)) {
        return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
    }
    return JSON.stringify(v ?? null);
}
return Object.freeze({ canonical });
})();

// ---- src/assemble.ts ------------------------------------------------------------------------------------------------
const __assemble = (() => {
const { CLAIM_OBSERVATION, VERIFICATION_RESULT } = __contract;
const ELEMENT_KINDS = { 'adl/business-rule': 'BusinessRule', 'adl/requirement': 'Requirement', 'adl/resource-writers': 'Resource', 'bdl/business-rule': 'rule', 'bdl/state-model': 'state-model' };
const uniq = (xs) => [...new Set(xs)].sort();
function argsOf(argv) {
    const out = {};
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i] ?? '';
        if (a.startsWith('--')) {
            const next = argv[i + 1];
            out[a.slice(2)] = next === undefined || next.startsWith('--') ? '' : (i++, next);
        }
    }
    return out;
}
function assembleResult(input) {
    const { declaration, pins, records, runError } = input;
    const spec = declaration.attestation;
    const declared = new Map(spec.checks.map((k) => [k.id, k]));
    const results = records.map((r) => ({
        check: r.check, ran: r.ran, path: r.path,
        ...(r.reached.length ? { reached: r.reached } : {}),
        ...(r.covers.length ? { covers: r.covers } : {}),
        ...(r.closes.length ? { closes: r.closes } : {}),
        ...(r.inputs ? { inputs: r.inputs } : {}),
        ...(r.observed ? { observed: r.observed } : {}),
        ...(r.detail ? { detail: r.detail } : {}),
    }));
    const notRecorded = spec.checks.map((k) => k.id).filter((id) => !records.some((r) => r.check === id));
    const state = results.length ? 'observation' : 'no-observation';
    const specRef = { id: spec.id, version: spec.version };
    const observation = results.length ? {
        profile: CLAIM_OBSERVATION, spec: specRef,
        boundTo: { commit: pins.commit, tree: pins.tree, attestation: pins.attestation, spec: specRef },
        environment: input.environment,
        results,
        ...(input.outOfBoundary.length ? { outOfBoundary: input.outOfBoundary } : {}),
    } : null;
    const completed = records.filter((r) => r.ran === 'completed');
    const failedToRun = records.filter((r) => r.ran === 'error' || r.ran === 'timeout');
    const code = runError
        ? { outcome: 'ERROR', reason: `the verifier could not run: ${runError}` }
        : failedToRun.length
            ? { outcome: 'ERROR', reason: `${failedToRun.length} check(s) could not run to a conclusion: ${failedToRun.map((r) => `${r.check} (${r.detail})`).join('; ')}` }
            : state === 'no-observation'
                ? { outcome: 'UNVERIFIED', reason: 'no check was recorded, so the run produced no observation' }
                : { outcome: 'UNVERIFIED', reason: 'informational: the observed values are in the claim observation; the Host judges them against the specification' };
    const kindKey = `${spec.claim.language}/${spec.claim.kind}`;
    const clause = spec.claim.clause ? (spec.claim.kind === 'requirement' ? `"${spec.claim.clause}" - quoted from the requirement's statement` : `"${spec.claim.clause}" - one clause, not the whole rule`) : null;
    const result = {
        profile: VERIFICATION_RESULT,
        verifier: { name: declaration.name, version: spec.version, digest: input.digest },
        model: { attestation: pins.attestation, changeState: pins.changeState, elements: [{ id: spec.claim.element, name: input.element?.name ?? declaration.verifies[0] ?? spec.claim.element, kind: input.element?.kind ?? ELEMENT_KINDS[kindKey] ?? spec.claim.kind }] },
        implementation: { commit: pins.commit, tree: pins.tree },
        expectation: { statement: clause ?? declaration.expectation ?? spec.boundary.statement, source: input.modelSource },
        method: uniq(records.map((r) => declared.get(r.check)?.method ?? '').filter(Boolean)).join('; ') || 'none: no check was recorded',
        evidence: input.evidence,
        coverage: {
            executed: completed.length,
            covered: uniq(completed.flatMap((r) => [r.path, ...r.reached])),
            uncovered: [...records.filter((r) => r.ran !== 'completed').map((r) => `${r.check}: ${r.ran}`), ...notRecorded.map((id) => `${id}: not recorded`)],
        },
        levels: { code, deployment: { outcome: 'UNVERIFIED', reason: 'not assessed' } },
        ...(input.semanticGaps?.length ? { semanticGaps: input.semanticGaps } : {}),
        ...(observation ? { attestation: observation } : {}),
    };
    return { state, result, notRecorded };
}
return Object.freeze({ ELEMENT_KINDS, uniq, argsOf, assembleResult });
})();

// ---- src/kit-writer.ts ----------------------------------------------------------------------------------------------
const __kit_writer = (() => {
const { CLAIM_OBSERVATION, CLAIM_RUBRIC, VERIFICATION_RESULT } = __contract;
const { argsOf, assembleResult, uniq } = __assemble;
const { canonical } = __canonical_json;
const { declarationCarriesClaim, declarationFindings, resultFindings } = __rules;
const PROFILES = Object.freeze({ result: VERIFICATION_RESULT, observation: CLAIM_OBSERVATION, rubric: CLAIM_RUBRIC });
const nodeProcess = () => {
    const p = globalThis.process;
    if (!p)
        throw new Error('the result writer runs under Node.js');
    return p;
};
const builtin = (id) => {
    const p = nodeProcess();
    if (typeof p.getBuiltinModule !== 'function')
        throw new Error(`the result writer needs Node.js 22.3 or later: it reads ${id} through process.getBuiltinModule`);
    return p.getBuiltinModule(id);
};
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const sha256 = (data) => `sha256:${builtin('node:crypto').createHash('sha256').update(data).digest('hex')}`;
const pathOf = (p) => (p instanceof URL || p.startsWith('file:') ? builtin('node:url').fileURLToPath(p) : p);
class ResultWriterError extends Error {
    findings;
    constructor(message, findings = []) {
        super(findings.length ? `${message}:\n${findings.map((f) => `  ${f.pointer}: ${f.message}`).join('\n')}` : message);
        this.findings = findings;
        this.name = 'ResultWriterError';
    }
}
function createResultWriter(options) {
    const fs = builtin('node:fs');
    const path = builtin('node:path');
    const proc = nodeProcess();
    const args = argsOf(options.argv ?? proc.argv.slice(2));
    let raw = options.declaration;
    if (typeof raw === 'string' || raw instanceof URL) {
        const file = pathOf(raw);
        try {
            raw = JSON.parse(fs.readFileSync(file, 'utf8'));
        }
        catch (e) {
            throw new ResultWriterError(`the declaration ${file} could not be read: ${e instanceof Error ? e.message : String(e)}`);
        }
    }
    const refused = declarationFindings(raw);
    if (refused.length)
        throw new ResultWriterError('the declaration is not one continuum-cli reads', refused);
    if (!declarationCarriesClaim(raw))
        throw new ResultWriterError('the declaration is valid and carries no claim specification: there is nothing for a claim verifier to record');
    const declaration = raw;
    const spec = declaration.attestation;
    if (!isObj(spec) || !Array.isArray(spec.checks) || !isObj(spec.claim) || !isObj(spec.boundary))
        throw new ResultWriterError('the claim specification has no checks, claim or boundary: check it with the SDK or let the Host say why');
    const mode = args.result ? 'conformance' : 'local';
    const pins = mode === 'conformance'
        ? { commit: args.commit ?? '', tree: args.tree ?? '', attestation: args.attestation ?? '', changeState: args['change-state'] ?? '' }
        : { commit: args.commit || '0'.repeat(40), tree: args.tree || '0'.repeat(40), attestation: args.attestation || 'local:not-compiled', changeState: args['change-state'] || 'local:not-compiled' };
    const out = args.out ? path.resolve(args.out) : null;
    const records = [];
    const environment = {};
    const outside = [];
    const evidence = [];
    let runError = null;
    const declared = (id) => {
        if (!spec.checks.some((k) => k.id === id))
            throw new ResultWriterError(`check "${id}" is not declared by ${spec.id}@${spec.version}; declared: ${spec.checks.map((k) => k.id).join(', ')}. An undeclared check counts for nothing`);
    };
    const record = (check, scope, ran, observed, detail) => {
        declared(check);
        if (!isObj(scope) || typeof scope.path !== 'string' || !scope.path)
            throw new ResultWriterError(`check "${check}": scope.path is required - the path or case the check is run on`);
        if (ran === 'completed' && !isObj(observed))
            throw new ResultWriterError(`check "${check}": observed must be an object of the values the check observed`);
        if (ran !== 'completed' && !detail)
            throw new ResultWriterError(`check "${check}": a check that did not complete needs the reason`);
        records.push({
            check, ran, path: scope.path, reached: uniq(scope.reached ?? []), covers: uniq(scope.covers ?? []), closes: uniq(scope.closes ?? []),
            inputs: scope.inputs === undefined ? null : sha256(canonical(scope.inputs)), observed, detail,
        });
    };
    const writer = {
        mode, pins, implementation: path.resolve(args.implementation || proc.cwd()), out, resultFile: args.result ? path.resolve(args.result) : null, declaration, spec,
        completed: (check, scope, observed) => record(check, scope, 'completed', observed, null),
        error: (check, scope, detail) => record(check, scope, 'error', null, detail),
        timeout: (check, scope, detail) => record(check, scope, 'timeout', null, detail),
        skipped: (check, scope, reason) => record(check, scope, 'skipped', null, reason),
        failed: (reason) => { runError = reason || 'the verifier failed'; },
        environment: (values) => { for (const [k, v] of Object.entries(values))
            environment[k] = String(v); },
        outOfBoundary: (observation) => { outside.push(observation); },
        attach(name, content, note) {
            if (!out)
                return name;
            if (path.isAbsolute(name) || name.split(/[\\/]/).includes('..'))
                throw new ResultWriterError(`attach: ${name} must be a file name inside the --out directory`);
            const bytes = typeof content === 'string' || content instanceof Uint8Array ? content : `${JSON.stringify(content, null, 2)}\n`;
            const file = path.join(out, name);
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, bytes);
            evidence.push({ ref: name, sha256: sha256(bytes), ...(note ? { note } : {}) });
            return name;
        },
        result() {
            const sources = options.sources.map(pathOf);
            const { result } = assembleResult({
                declaration, pins, records, runError, evidence: [...evidence], modelSource: options.modelSource,
                environment: { node: proc.version, platform: proc.platform, ...environment },
                outOfBoundary: [...outside],
                digest: sha256(sources.map((f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n') : '')).join('\n')),
                element: options.element, semanticGaps: options.semanticGaps,
            });
            const findings = mode === 'conformance' ? resultFindings(result, pins, { requireIdentity: true }) : resultFindings(result);
            if (findings.length)
                throw new ResultWriterError('the result does not meet continuum-verification-result/0', findings);
            return result;
        },
        write(file) {
            const target = file ? path.resolve(file) : writer.resultFile;
            if (!target)
                throw new ResultWriterError('no result file: pass --result (the CLI does), or a file to write()');
            const text = `${JSON.stringify(writer.result(), null, 2)}\n`;
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.writeFileSync(target, text);
            return target;
        },
    };
    return writer;
}
return Object.freeze({ PROFILES, ResultWriterError, createResultWriter });
})();

export const { createResultWriter, ResultWriterError, PROFILES } = __kit_writer;
