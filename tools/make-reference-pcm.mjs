// Full reference PCM for every committed fixture, from an INDEPENDENT decoder: ffmpeg's mp3float (TEST-ONLY tool, never shipped).
// This file deliberately imports nothing from src/: the reference must not depend on the decoder it is used to judge.
// The invocation is byte-for-byte the one tools/make-reference-metrics.mjs used for the reported result (docs/VERIFICATION.md §1):
//   ffmpeg -v error -c:a mp3float -f mp3 -i <fixture> -f f32le -
// Output: test/fixtures/reference/<fixture>.f32le (interleaved 32-bit float, native rate and channel count, no resampling, no dither)
// and test/fixtures/reference/MANIFEST.json (the tool, its binary digest, and a digest per input and output).
// Usage: node tools/make-reference-pcm.mjs [ffmpeg]
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const ffmpeg = process.argv[2] || '.tools/ffmpeg.exe';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const ARGS = (path) => ['-v', 'error', '-c:a', 'mp3float', '-f', 'mp3', '-i', path, '-f', 'f32le', '-'];
const version = spawnSync(ffmpeg, ['-version'], { encoding: 'utf8' }).stdout.split(/\r?\n/)[0];
mkdirSync('test/fixtures/reference', { recursive: true });
const files = [];
for (const f of readdirSync('test/fixtures').filter((n) => n.endsWith('.mp3')).sort()) {
  const path = 'test/fixtures/' + f;
  const r = spawnSync(ffmpeg, ARGS(path), { maxBuffer: 1 << 28 });
  if (r.status !== 0 || !r.stdout.length) throw new Error(`${f}: ffmpeg failed: ${r.stderr}`);
  const out = `test/fixtures/reference/${f}.f32le`;
  writeFileSync(out, r.stdout);
  files.push({ fixture: f, fixtureSha256: sha(readFileSync(path)), reference: out.replace('test/fixtures/', ''), referenceSha256: sha(r.stdout), bytes: r.stdout.length, format: 'f32le interleaved' });
  console.log(f, r.stdout.length, 'bytes');
}
writeFileSync('test/fixtures/reference/MANIFEST.json', JSON.stringify({
  profile: 'mp3-playback-reference-pcm/1',
  decoder: 'ffmpeg mp3float (independent of src/; test-only)',
  tool: { version, binarySha256: sha(readFileSync(ffmpeg)) },
  invocation: ['ffmpeg', ...ARGS('<fixture>')].join(' '),
  generatedBy: 'tools/make-reference-pcm.mjs',
  files,
}, null, 1) + '\n');
