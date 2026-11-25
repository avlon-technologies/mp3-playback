// Derived decoder tables for MPEG audio Layer III (ISO/IEC 11172-3, ISO/IEC 13818-3).
import { HUFFMAN, LINBITS, QUAD_CODES, QUAD_BITS, ENWINDOW } from './tables-data.js';

// ---- header tables -------------------------------------------------------
export const BITRATES_V1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
export const BITRATES_V2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
export const SAMPLERATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

// ---- scalefactor band boundaries (line indices) ----------------------------
const cum = (widths) => { const a = [0]; for (const w of widths) a.push(a[a.length - 1] + w); return a; };
export const SFB_LONG = {
  44100: cum([4, 4, 4, 4, 4, 4, 6, 6, 8, 8, 10, 12, 16, 20, 24, 28, 34, 42, 50, 54, 76, 158]),
  48000: cum([4, 4, 4, 4, 4, 4, 6, 6, 6, 8, 10, 12, 16, 18, 22, 28, 34, 40, 46, 54, 54, 192]),
  32000: cum([4, 4, 4, 4, 4, 4, 6, 6, 8, 10, 12, 16, 20, 24, 30, 38, 46, 56, 68, 84, 102, 26]),
  22050: cum([6, 6, 6, 6, 6, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 38, 46, 52, 60, 68, 58, 54]),
  24000: cum([6, 6, 6, 6, 6, 6, 8, 10, 12, 14, 16, 18, 22, 26, 32, 38, 46, 54, 62, 70, 76, 36]),
  16000: cum([6, 6, 6, 6, 6, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 38, 46, 52, 60, 68, 58, 54]),
  11025: cum([6, 6, 6, 6, 6, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 38, 46, 52, 60, 68, 58, 54]),
  12000: cum([6, 6, 6, 6, 6, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 38, 46, 52, 60, 68, 58, 54]),
  8000: cum([12, 12, 12, 12, 12, 12, 16, 20, 24, 28, 32, 40, 48, 56, 64, 76, 90, 2, 2, 2, 2, 2]),
};
export const SFB_SHORT = {
  44100: cum([4, 4, 4, 4, 6, 8, 10, 12, 14, 18, 22, 30, 56]),
  48000: cum([4, 4, 4, 4, 6, 6, 10, 12, 14, 16, 20, 26, 66]),
  32000: cum([4, 4, 4, 4, 6, 8, 12, 16, 20, 26, 34, 42, 12]),
  22050: cum([4, 4, 4, 6, 6, 8, 10, 14, 18, 26, 32, 42, 18]),
  24000: cum([4, 4, 4, 6, 8, 10, 12, 14, 18, 24, 32, 44, 12]),
  16000: cum([4, 4, 4, 6, 8, 10, 12, 14, 18, 24, 30, 40, 18]),
  11025: cum([4, 4, 4, 6, 8, 10, 12, 14, 18, 24, 30, 40, 18]),
  12000: cum([4, 4, 4, 6, 8, 10, 12, 14, 18, 24, 30, 40, 18]),
  8000: cum([8, 8, 8, 12, 16, 20, 24, 28, 36, 2, 2, 2, 26]),
};
for (const r of Object.keys(SFB_LONG)) {
  if (SFB_LONG[r][22] !== 576) throw new Error('bad long sfb table ' + r);
  if (SFB_SHORT[r][13] !== 192) throw new Error('bad short sfb table ' + r);
}

export const PRETAB = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 3, 3, 3, 2, 0];
export const SLEN1 = [0, 0, 0, 0, 3, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4];
export const SLEN2 = [0, 1, 2, 3, 0, 1, 2, 3, 1, 2, 3, 1, 2, 3, 2, 3];
// MPEG-2 LSF scalefactor partitions: [table][long|short|mixed][4]
export const LSF_NSFB = [
  [[6, 5, 5, 5], [9, 9, 9, 9], [6, 9, 9, 9]],
  [[6, 5, 7, 3], [9, 9, 12, 6], [6, 9, 12, 6]],
  [[11, 10, 0, 0], [18, 18, 0, 0], [15, 18, 0, 0]],
  [[7, 7, 7, 0], [12, 12, 12, 0], [6, 15, 12, 0]],
  [[6, 6, 6, 3], [12, 9, 9, 6], [6, 12, 9, 6]],
  [[8, 8, 5, 0], [15, 12, 9, 0], [6, 18, 9, 0]],
];

// ---- Huffman decode trees ---------------------------------------------------
// tree[2n + bit] > 0 : child node; < 0 : leaf, symbol = -v - 1; 0 : absent (invalid code)
function buildTree(entries) {
  const tree = [0, 0];
  let nodes = 1;
  for (const [x, y, len, code] of entries) {
    let node = 0;
    for (let b = len - 1; b >= 0; b--) {
      const bit = (code >> b) & 1;
      if (b === 0) tree[node * 2 + bit] = -((x << 4 | y) + 1);
      else {
        let next = tree[node * 2 + bit];
        if (next <= 0) { next = nodes++; tree.push(0, 0); tree[node * 2 + bit] = next; }
        node = next;
      }
    }
  }
  return Int32Array.from(tree);
}
const trees = {};
for (const n of Object.keys(HUFFMAN)) trees[n] = buildTree(HUFFMAN[n]);

/** big_values table for ISO table_select 0..31: {tree, linbits} or null for table 0 (all zero). */
export const BIG_TABLES = [];
for (let n = 0; n < 32; n++) {
  if (n === 0) { BIG_TABLES.push(null); continue; }
  const base = n >= 24 ? 24 : n >= 16 ? 16 : n;
  BIG_TABLES.push(trees[base] ? { tree: trees[base], linbits: LINBITS[n] ?? 0 } : undefined); // 4 and 14 are undefined (invalid)
}
function buildQuad(i) {
  // leaf symbol is the 4-bit value (v w x y), stored as x = sym >> 2, y = sym & 3
  const e2 = [];
  for (let s = 0; s < 16; s++) e2.push([s >> 2, s & 3, QUAD_BITS[i][s], QUAD_CODES[i][s]]);
  return buildTree(e2);
}
export const QUAD_TREES = [buildQuad(0), buildQuad(1)];

// ---- numeric tables ------------------------------------------------------------
export const POW43 = new Float64Array(8207 + 16);
for (let i = 0; i < POW43.length; i++) POW43[i] = Math.pow(i, 4 / 3);

export const IS_RATIO = new Float64Array(7); // tan(i*pi/12) based, MPEG-1 intensity
for (let i = 0; i < 7; i++) IS_RATIO[i] = Math.tan(i * Math.PI / 12);

const c = [-0.6, -0.535, -0.33, -0.185, -0.095, -0.041, -0.0142, -0.0037];
export const ALIAS_CS = Float64Array.from(c, (v) => 1 / Math.sqrt(1 + v * v));
export const ALIAS_CA = Float64Array.from(c, (v) => v / Math.sqrt(1 + v * v));

// IMDCT windows and cosine tables
export const WIN_LONG = new Float64Array(36), WIN_START = new Float64Array(36), WIN_STOP = new Float64Array(36), WIN_SHORT = new Float64Array(12);
for (let i = 0; i < 36; i++) WIN_LONG[i] = Math.sin(Math.PI / 36 * (i + 0.5));
for (let i = 0; i < 18; i++) WIN_START[i] = WIN_LONG[i];
for (let i = 18; i < 24; i++) WIN_START[i] = 1;
for (let i = 24; i < 30; i++) WIN_START[i] = Math.sin(Math.PI / 12 * (i - 18 + 0.5));
for (let i = 6; i < 12; i++) WIN_STOP[i] = Math.sin(Math.PI / 12 * (i - 6 + 0.5));
for (let i = 12; i < 18; i++) WIN_STOP[i] = 1;
for (let i = 18; i < 36; i++) WIN_STOP[i] = WIN_LONG[i];
for (let i = 0; i < 12; i++) WIN_SHORT[i] = Math.sin(Math.PI / 12 * (i + 0.5));
export const COS36 = new Float64Array(36 * 18); // [i][k]
for (let i = 0; i < 36; i++) for (let k = 0; k < 18; k++) COS36[i * 18 + k] = Math.cos(Math.PI / 72 * (2 * i + 1 + 18) * (2 * k + 1));
export const COS12 = new Float64Array(12 * 6);
for (let i = 0; i < 12; i++) for (let k = 0; k < 6; k++) COS12[i * 6 + k] = Math.cos(Math.PI / 24 * (2 * i + 1 + 6) * (2 * k + 1));

// Polyphase synthesis matrix and window
export const SYNTH_N = new Float64Array(64 * 32);
for (let i = 0; i < 64; i++) for (let k = 0; k < 32; k++) SYNTH_N[i * 32 + k] = Math.cos((16 + i) * (2 * k + 1) * Math.PI / 64);
export const SYNTH_D = new Float64Array(512);
for (let i = 0; i <= 256; i++) {
  const v = ENWINDOW[i] / 65536;
  SYNTH_D[i] = v;
  if (i !== 0) SYNTH_D[512 - i] = (i & 63) !== 0 ? -v : v;
}
