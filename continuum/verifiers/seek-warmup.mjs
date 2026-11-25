// Claim verifier for the business rule SeekWarmup (continuum/verification/seek-warmup.verification.json).
//   "decodes and discards the warm-up output, then drops the leading samples so the first sample delivered is the requested one"
//
// Written WITHOUT the @avlon/continuum-conformance SDK (it is served by a private feed that a clean `npm ci` cannot reach). The
// result document follows continuum-verification-result/0 and its attestation continuum-claim-observation/0 exactly as the SDK's
// runVerifier writes them, and is validated locally with `continuum-conformance check-result`.
// It records VALUES the checks observed, never verdicts or levels: the Host judges them against the declaration.
//
//   node continuum/verifiers/seek-warmup.mjs --implementation <checkout> [--result <file> --out <dir> --commit <sha> --tree <sha> --attestation <s> --change-state <s>]
// Without --result nothing is written and nothing is judged: a local preview is printed.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const declarationFile = join(here, '..', 'verification', 'seek-warmup.verification.json');
const MODEL_SOURCE = 'continuum/model/mp3-plackback.adl';
const FIXTURE = 'test/fixtures/fx_stereo_44k_cbr128_joint.mp3';
const READER_FILE = 'src/decoder/mp3file.js';

// ---- helpers shared with the SDK's wire format -----------------------------------------------------------------------------------
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const canonical = (v) => (Array.isArray(v) ? `[${v.map(canonical).join(',')}]`
  : isObj(v) ? `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`
    : JSON.stringify(v ?? null));
const sha256 = (data) => `sha256:${createHash('sha256').update(data).digest('hex')}`;
const digestOf = (v) => sha256(canonical(v));
const uniq = (xs) => [...new Set(xs)].sort();
const messageOf = (e) => (e instanceof Error ? e.message : String(e));
const git = (cwd, ...args) => { try { return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null; } catch { return null; } };

function argsOf(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? '';
    if (a.startsWith('--')) { const next = argv[i + 1]; out[a.slice(2)] = next === undefined || next.startsWith('--') ? '' : (i++, next); }
  }
  return out;
}

// ---- the claim's observations ---------------------------------------------------------------------------------------------------------
/** Lex the source of mp3file.js: names of Mp3Reader methods that POSITION the reader, i.e. assign this.next or this.drop a computed target. */
function discoverSeekMethods(source) {
  const text = source.replace(/\r\n/g, '\n');
  const start = text.search(/\bclass\s+Mp3Reader\b/);
  if (start < 0) return { methods: [], unresolved: ['class Mp3Reader not found'] };
  const open = text.indexOf('{', start);
  let depth = 0, end = open;
  for (let i = open; i < text.length; i++) { if (text[i] === '{') depth++; else if (text[i] === '}' && --depth === 0) { end = i; break; } }
  const body = text.slice(open + 1, end);
  const methods = [];
  const re = /^ {2}(?:async\s+)?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{/gm; // methods are declared at class-body indentation (2 spaces)
  let m;
  while ((m = re.exec(body))) {
    let d = 0, j = body.indexOf('{', m.index + m[0].length - 1), stop = j;
    for (let i = j; i < body.length; i++) { if (body[i] === '{') d++; else if (body[i] === '}' && --d === 0) { stop = i; break; } }
    methods.push({ name: m[1], text: body.slice(j, stop + 1) });
  }
  const unresolved = [];
  const positioning = [];
  for (const meth of methods) {
    // plain assignments only (not ==, not +=); a constant 0 is initialisation (constructor) or consumption (read), not positioning
    const assigns = [...meth.text.matchAll(/this\.(next|drop)\s*=(?!=)\s*([^;\n]+)/g)].map((a) => ({ field: a[1], rhs: a[2].trim() }));
    if (!assigns.length) continue;
    const computed = assigns.some((a) => !/^0\b/.test(a.rhs));
    if (computed && meth.name !== 'constructor') positioning.push(meth.name);
    if (computed && meth.name === 'constructor') unresolved.push('constructor assigns a computed position');
  }
  return { methods: positioning, unresolved, assignedBy: methods.filter((x) => /this\.(next|drop)\s*(\+?=)(?!=)/.test(x.text)).map((x) => x.name) };
}

async function observe(run) {
  const impl = run.implementation;
  const modPath = join(impl, READER_FILE);
  const mod = await import(pathToFileURL(modPath).href);
  const { Mp3File, decodeAll } = mod;
  const bytes = new Uint8Array(readFileSync(join(impl, FIXTURE)));
  const maxDiff = (got, full, target, frames) => {
    let d = 0;
    const n = Math.min(got.channels[0].length, frames * 1152);
    for (let c = 0; c < got.channels.length; c++) for (let i = 0; i < n; i++) d = Math.max(d, Math.abs(got.channels[c][i] - full.channels[c][target + i]));
    return d;
  };
  const seekRead = (file, target) => { const r = file.createReader(); const returned = r.seek(target); const got = r.read(4); return { returned, got }; };

  await run.check('seek-scope', { path: 'src/decoder/**', inputs: { file: READER_FILE, digest: sha256(readFileSync(modPath, 'utf8').replace(/\r\n/g, '\n')) } }, async () => {
    const lex = discoverSeekMethods(readFileSync(modPath, 'utf8'));
    return { method: 'lexing src/decoder/mp3file.js for methods of Mp3Reader that assign this.next or this.drop a computed target (the constructor and read() only initialise or consume it)', discovered: lex.methods.map((n) => `${READER_FILE}#Mp3Reader.${n}`), unresolved: lex.unresolved };
  });

  await run.check('seek-start-allowed', { path: `${READER_FILE}#Mp3Reader.seek`, inputs: { fixture: FIXTURE, target: 'floor(totalSamples / 2)' } }, async () => {
    const file = new Mp3File(bytes); const full = decodeAll(bytes);
    const target = Math.floor(file.totalSamples / 2);
    const { got } = seekRead(file, target);
    return { startsAtTarget: got.start === target, matchesContinuousDecode: maxDiff(got, full, target, 4) < 1e-7 };
  });

  await run.check('seek-start-rejected', { path: `${READER_FILE}#Mp3Reader.seek`, inputs: { fixture: FIXTURE, target: 'floor(totalSamples / 2)' } }, async () => {
    const file = new Mp3File(bytes);
    const target = Math.floor(file.totalSamples / 2);
    const { got } = seekRead(file, target);
    const frameStart = file.frameForSample(target) * file.samplesPerFrame - file.skipStart; // sample index of the first sample of the frame holding the target
    const len = got.channels[0].length;
    return { warmupSamplesDelivered: Math.max(0, Math.min(len, target - got.start)), deliveredStartEqualsFrameStart: got.start === frameStart && frameStart !== target };
  });

  await run.check('seek-start-boundary', { path: `${READER_FILE}#Mp3Reader.seek`, inputs: { fixture: FIXTURE, targets: [0, 'inside frame 2'] } }, async () => {
    const file = new Mp3File(bytes); const full = decodeAll(bytes);
    let startsAtTarget = true, matchesContinuousDecode = true;
    for (const target of [0, 2 * file.samplesPerFrame + 500 - file.skipStart]) {
      const { got } = seekRead(file, target);
      startsAtTarget = startsAtTarget && got.start === target;
      matchesContinuousDecode = matchesContinuousDecode && maxDiff(got, full, target, 4) < 1e-7;
    }
    return { startsAtTarget, matchesContinuousDecode };
  });
}

// ---- runner: records, builds the result document, writes it -------------------------------------------------------------------------
const args = argsOf(process.argv.slice(2));
const declaration = JSON.parse(readFileSync(declarationFile, 'utf8'));
const spec = declaration.attestation;
const mode = args.result ? 'conformance' : 'local';
const implementation = resolve(args.implementation || process.cwd());
const pins = mode === 'conformance'
  ? { commit: args.commit ?? '', tree: args.tree ?? '', attestation: args.attestation ?? '', changeState: args['change-state'] ?? '' }
  : { commit: args.commit || git(implementation, 'rev-parse', 'HEAD') || '0'.repeat(40), tree: args.tree || git(implementation, 'rev-parse', 'HEAD^{tree}') || '0'.repeat(40), attestation: 'local:not-compiled', changeState: 'local:not-compiled' };
const out = args.out ? resolve(args.out) : null;
if (out) mkdirSync(out, { recursive: true });
const declared = new Map(spec.checks.map((k) => [k.id, k]));
const records = [];
const evidence = [];
const write = (name, content, note) => {
  if (!out) return;
  const bytes = typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`;
  writeFileSync(join(out, name), bytes);
  evidence.push({ ref: name, sha256: sha256(bytes), ...(note ? { note } : {}) });
};
const run = {
  implementation,
  async check(id, scope, body) {
    const check = declared.get(id);
    if (!check) throw new Error(`check "${id}" is not declared by ${spec.id}@${spec.version}`);
    const record = { check: id, ran: 'completed', path: scope.path, inputs: scope.inputs === undefined ? null : digestOf(scope.inputs), expected: check.criterion, observed: null, detail: null };
    try {
      const observed = await body();
      if (!isObj(observed)) throw new Error('the check body must return an object of the values it observed');
      record.observed = observed;
    } catch (e) { record.ran = 'error'; record.detail = messageOf(e) || 'the check threw'; }
    records.push(record);
  },
};

let runError = null;
try { await observe(run); } catch (e) { runError = messageOf(e) || 'the verifier threw'; }

const results = records.map((r) => ({ check: r.check, ran: r.ran, path: r.path, ...(r.inputs ? { inputs: r.inputs } : {}), ...(r.observed ? { observed: r.observed } : {}), ...(r.detail ? { detail: r.detail } : {}) }));
const notRecorded = spec.checks.map((k) => k.id).filter((id) => !records.some((r) => r.check === id));
const state = results.length ? 'observation' : 'no-observation';
write('observations.json', { note: 'What each check was expected to observe (the specification criterion) and what it observed. The Host computes every pass, verdict and level.', specification: { id: spec.id, version: spec.version }, claim: spec.claim, state, checks: records, notRecorded, ...(runError ? { runError } : {}) }, 'expected and observed values for every recorded check');
const completed = records.filter((r) => r.ran === 'completed');
const failed = records.filter((r) => r.ran === 'error');
const code = runError ? { outcome: 'ERROR', reason: `the verifier could not run: ${runError}` }
  : failed.length ? { outcome: 'ERROR', reason: `${failed.length} check(s) could not run to a conclusion: ${failed.map((r) => `${r.check} (${r.detail})`).join('; ')}` }
    : state === 'no-observation' ? { outcome: 'UNVERIFIED', reason: 'no check was recorded, so the run produced no observation' }
      : { outcome: 'UNVERIFIED', reason: 'informational: the observed values are in the claim observation; the Host judges them against the specification' };
const specRef = { id: spec.id, version: spec.version };
const sourceText = readFileSync(fileURLToPath(import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const result = {
  profile: 'continuum-verification-result/0',
  verifier: { name: declaration.name, version: spec.version, digest: sha256(sourceText) },
  model: { attestation: pins.attestation, changeState: pins.changeState, elements: [{ id: spec.claim.element, name: declaration.verifies[0], kind: 'BusinessRule' }] },
  implementation: { commit: pins.commit, tree: pins.tree },
  expectation: { statement: `"${spec.claim.clause}" - one clause, not the whole rule`, source: MODEL_SOURCE },
  method: uniq(records.map((r) => declared.get(r.check).method)).join('; ') || 'none: no check was recorded',
  evidence,
  coverage: {
    executed: completed.length,
    covered: uniq(completed.map((r) => r.path)),
    uncovered: [...records.filter((r) => r.ran !== 'completed').map((r) => `${r.check}: ${r.ran}`), ...notRecorded.map((id) => `${id}: not recorded`)],
  },
  levels: { code, deployment: { outcome: 'UNVERIFIED', reason: 'not assessed' } },
  ...(state === 'observation' ? {
    attestation: {
      profile: 'continuum-claim-observation/0', spec: specRef,
      boundTo: { commit: pins.commit, tree: pins.tree, attestation: pins.attestation, spec: specRef },
      environment: { node: process.version, platform: process.platform },
      results,
    },
  } : {}),
};

const lines = [
  `${declaration.name}: ${state === 'observation' ? `${records.length} check(s) recorded` : 'NO OBSERVATION'}${args.result ? `, result written to ${resolve(args.result)}` : ' (local run: nothing written, nothing judged)'}`,
  ...records.map((r) => {
    const exp = r.expected.equals ? Object.keys(r.expected.equals).filter((k) => canonical(r.observed?.[k]) !== canonical(r.expected.equals[k])).map((k) => `${k} is ${JSON.stringify(r.observed?.[k] ?? null)}, expected ${JSON.stringify(r.expected.equals[k])}`) : [];
    return `  ${r.check} on ${r.path}: ${r.ran === 'completed' ? (r.expected.equals ? (exp.length ? 'observed, DIFFERS from equals - ' + exp.join('; ') : 'observed, agrees with equals') : 'observed ' + JSON.stringify(r.observed)) : r.ran.toUpperCase() + ' - ' + r.detail}`;
  }),
  ...notRecorded.map((id) => `  ${id}: not recorded`),
  'The comparison with equals is a local preview. The Host computes every pass, verdict and level.',
];
process.stderr.write(`${lines.join('\n')}\n`);
if (args.result) {
  mkdirSync(dirname(resolve(args.result)), { recursive: true });
  writeFileSync(resolve(args.result), `${JSON.stringify(result, null, 2)}\n`);
}
if (existsSync(resolve(args.result || '.'))) void 0;
