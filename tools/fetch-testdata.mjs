// Downloads freely licensed real-world MP3s and ISO-style conformance bitstreams (TEST DATA ONLY) and writes
// testdata/real/MANIFEST.json and testdata/iso/MANIFEST.json with provenance + sha256.
// Usage: node tools/fetch-testdata.mjs        (binaries are gitignored; this script reproduces them)
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const UA = 'mp3-playback-test-fetch/0.1 (test fixture download)';
const sha = (b) => createHash('sha256').update(b).digest('hex');
async function get(url) {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (r.ok) return Buffer.from(await r.arrayBuffer());
    if ((r.status === 429 || r.status >= 500) && attempt < 6) { await new Promise((ok) => setTimeout(ok, 5000 * (attempt + 1))); continue; } // be polite: back off
    throw new Error(`${url}: HTTP ${r.status}`);
  }
}

const REAL = [
  { file: 'medley_1921_recording.mp3', title: 'Medley (Oh me! Oh my!, Two little girls in blue, Dolly) 1921 recording', license: 'Public domain', page: 'https://commons.wikimedia.org/wiki/File:Medley_(Oh_me!_Oh_my!,_Two_little_girls_in_blue,_Dolly)_1921_recording.mp3', url: 'https://upload.wikimedia.org/wikipedia/commons/f/f1/Medley_%28Oh_me%21_Oh_my%21%2C_Two_little_girls_in_blue%2C_Dolly%29_1921_recording.mp3' },
  { file: 'amethyst_to_be_free.mp3', title: 'Amethyst - To be free', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Amethyst-tobefree.mp3', url: 'https://upload.wikimedia.org/wikipedia/commons/a/a4/Amethyst-tobefree.mp3' },
  { file: 'caspian_tern_xc432679.mp3', title: 'Hydroprogne caspia - Caspian Tern XC432679', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Hydroprogne_caspia_-_Caspian_Tern_XC432679.mp3', url: 'https://upload.wikimedia.org/wikipedia/commons/9/9b/Hydroprogne_caspia_-_Caspian_Tern_XC432679.mp3' },
  { file: 'lb_jarretelle1.mp3', title: 'Lb-jarretelle1 (spoken word)', license: 'CC0', page: 'https://commons.wikimedia.org/wiki/File:Lb-jarretelle1.mp3', url: 'https://upload.wikimedia.org/wikipedia/commons/e/e9/Lb-jarretelle1.mp3' },
];

// ISO/IEC 11172-4 style conformance streams as redistributed in the minimp3 repository (CC0), with 16-bit reference .pcm
const ISO_BASE = 'https://raw.githubusercontent.com/lieff/minimp3/master/vectors/';
const ISO = ['l3-compl', 'l3-he_32khz', 'l3-he_44khz', 'l3-he_48khz', 'l3-he_mode', 'l3-hecommon', 'l3-si', 'l3-si_block', 'l3-si_huff',
  'l3-sin1k0db', 'l3-test45', 'l3-test46', 'M2L3_bitrate_16_all', 'M2L3_bitrate_22_all', 'M2L3_bitrate_24_all', 'M2L3_compl24', 'M2L3_noise'];

await mkdir('testdata/real', { recursive: true });
await mkdir('testdata/iso', { recursive: true });

const realOut = [];
for (const r of REAL) {
  const b = await get(r.url);
  await writeFile('testdata/real/' + r.file, b);
  realOut.push({ ...r, bytes: b.length, sha256: sha(b), fetched: new Date().toISOString().slice(0, 10) });
  console.log('real', r.file, b.length);
}
await writeFile('testdata/real/MANIFEST.json', JSON.stringify({ note: 'Real-world recordings from Wikimedia Commons; licence per file. Binaries not committed.', files: realOut }, null, 1));

const isoOut = [];
for (const n of ISO) {
  const bit = await get(ISO_BASE + n + '.bit');
  const pcm = await get(ISO_BASE + n + '.pcm');
  await writeFile(`testdata/iso/${n}.bit`, bit); await writeFile(`testdata/iso/${n}.pcm`, pcm);
  isoOut.push({ stream: n + '.bit', reference_pcm: n + '.pcm', bit_bytes: bit.length, pcm_bytes: pcm.length, sha256_bit: sha(bit), sha256_pcm: sha(pcm), url: ISO_BASE + n + '.bit' });
  console.log('iso', n, bit.length, pcm.length);
}
await writeFile('testdata/iso/MANIFEST.json', JSON.stringify({ note: 'Conformance bitstreams and reference PCM from github.com/lieff/minimp3 vectors/ (CC0). Used as TEST DATA only.', files: isoOut }, null, 1));
void readFile;
