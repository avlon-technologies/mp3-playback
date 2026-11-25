// Enforces the hard constraint: the shipped playback path decodes MP3 itself. No platform/browser/third-party decoder may be
// referenced anywhere in the shipped code (web/, src/, server.mjs). Platform use is limited to file access, UI and PCM output.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const FORBIDDEN = [
  ['decodeAudioData', /decodeAudioData/],
  ['new Audio(', /new\s+Audio\s*\(/],
  ['<audio> element', /<\s*audio[\s>]/i],
  ['<video> element', /<\s*video[\s>]/i],
  ['createElement audio/video', /createElement\(\s*['"`](audio|video)['"`]/],
  ['MediaSource', /MediaSource/],
  ['createMediaElementSource', /createMediaElementSource/],
  ['createMediaStreamSource', /createMediaStreamSource/],
  ['AudioDecoder (WebCodecs)', /\bAudioDecoder\b/],
  ['HTMLMediaElement', /HTMLMediaElement/],
  ['spawning external programs', /child_process|\bspawn(Sync)?\(|\bexecFile(Sync)?\(/],
  ['third-party decoder libraries', /libmpg123|minimp3|libmad|mpg123/i],
  ['bare-module imports (no dependencies on the shipped path)', /\bfrom\s+['"](?!node:)[^./'"][^'"]*['"]/],
];

function files(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...files(p));
    else if (/\.(js|mjs|html|css)$/.test(name)) out.push(p);
  }
  return out;
}

test('shipped code (web/, src/, server.mjs) uses no platform or third-party MP3 decoder', () => {
  const targets = [...files(join(root, 'web')), ...files(join(root, 'src')), join(root, 'server.mjs')];
  assert.ok(targets.length >= 10, 'found the shipped sources: ' + targets.length);
  const hits = [];
  for (const f of targets) {
    const text = readFileSync(f, 'utf8');
    for (const [label, re] of FORBIDDEN) if (re.test(text)) hits.push(`${f}: ${label}`);
  }
  assert.deepEqual(hits, [], 'forbidden decoder references on the shipped playback path');
});

test('the only audio output primitive in the page is an AudioWorklet fed with our PCM', () => {
  const player = readFileSync(join(root, 'web', 'player.js'), 'utf8');
  assert.match(player, /AudioWorkletNode/);
  assert.match(player, /new Worker\(/);
  const worklet = readFileSync(join(root, 'web', 'pcm-worklet.js'), 'utf8');
  assert.match(worklet, /registerProcessor\('pcm-player'/);
  const worker = readFileSync(join(root, 'web', 'decoder-worker.js'), 'utf8');
  assert.match(worker, /\/src\/decoder\/mp3file\.js/);
});
