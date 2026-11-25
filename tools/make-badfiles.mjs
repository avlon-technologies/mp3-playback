// Creates the recovery-case fixtures in testdata/bad/ (gitignored) from generated/real MP3s.
// Usage: node tools/make-badfiles.mjs   (needs .tools/ffmpeg.exe only for the Layer II file)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

mkdirSync('testdata/bad', { recursive: true });
const good = readFileSync('testdata/generated/stereo_44k_cbr128_joint.mp3');

writeFileSync('testdata/bad/not-audio.mp3', 'This is a plain text file that has been named .mp3.\nIt contains no audio at all.\n'.repeat(40));
writeFileSync('testdata/bad/empty.mp3', Buffer.alloc(0));

// a PNG-looking binary
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(3000, 7)]);
writeFileSync('testdata/bad/picture.mp3', png);

// truncated: first 40% of a valid file
writeFileSync('testdata/bad/truncated.mp3', good.subarray(0, Math.floor(good.length * 0.4)));

// corrupt: valid file with 3 stretches of noise written over the middle
const c = Buffer.from(good);
let x = 4242;
for (const start of [50000, 90000, 130000]) for (let i = start; i < start + 900; i++) { x = (x * 1103515245 + 12345) >>> 0; c[i] = x >>> 24; }
writeFileSync('testdata/bad/corrupt-frames.mp3', c);

// Layer II (MP2) stream with an .mp3 name
const r = spawnSync('.tools/ffmpeg.exe', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-c:a', 'mp2', '-f', 'mp2', 'testdata/bad/layer2.mp3']);
if (r.status !== 0) console.error('mp2 encode failed', String(r.stderr));
console.log('wrote testdata/bad/*');
