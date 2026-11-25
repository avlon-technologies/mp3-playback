// MPEG audio frame header parsing and file-level structure (ID3, Xing/Info/VBRI/LAME tags).
import { BITRATES_V1, BITRATES_V2, SAMPLERATES } from './tables.js';

export class Mp3Error extends Error {
  constructor(message, code = 'invalid') { super(message); this.name = 'Mp3Error'; this.code = code; }
}

/** Parse a 4-byte header at b[o]. Returns null if it is not a valid MPEG audio header. */
export function parseHeader(b, o) {
  if (o + 4 > b.length) return null;
  const h = (b[o] << 24 | b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3]) >>> 0;
  if ((h >>> 21) !== 0x7ff) return null;
  const versionBits = (h >>> 19) & 3; // 0 = MPEG-2.5, 2 = MPEG-2, 3 = MPEG-1, 1 = reserved
  const layerBits = (h >>> 17) & 3; // 1 = Layer III
  if (versionBits === 1 || layerBits === 0) return null;
  const brIdx = (h >>> 12) & 15;
  const srIdx = (h >>> 10) & 3;
  if (brIdx === 15 || srIdx === 3) return null;
  const mode = (h >>> 6) & 3;
  const lsf = versionBits !== 3;
  const layer = 4 - layerBits; // 3 = III, 2 = II, 1 = I
  return {
    lsf, layer, hasCrc: ((h >>> 16) & 1) === 0,
    bitrateIdx: brIdx,
    bitrate: layer === 3 ? (lsf ? BITRATES_V2 : BITRATES_V1)[brIdx] : 0,
    versionBits,
    sampleRate: SAMPLERATES[versionBits][srIdx],
    padding: (h >>> 9) & 1,
    mode, modeExt: (h >>> 4) & 3,
    channels: mode === 3 ? 1 : 2,
    samplesPerFrame: lsf ? 576 : 1152,
    sideInfoSize: lsf ? (mode === 3 ? 9 : 17) : (mode === 3 ? 17 : 32),
    frameSize: 0,
    version: versionBits === 3 ? 'MPEG-1' : versionBits === 2 ? 'MPEG-2' : 'MPEG-2.5',
  };
}

/** Layer III header + frame size, or null (also null for Layer I/II and free-format). */
export function parseLayer3Header(b, o) {
  const h = parseHeader(b, o);
  if (!h || h.layer !== 3 || h.bitrate === 0) return null;
  h.frameSize = Math.floor((h.lsf ? 72 : 144) * h.bitrate * 1000 / h.sampleRate) + h.padding;
  if (h.frameSize < 4 + 2 + h.sideInfoSize) return null;
  return h;
}

export function id3v2Length(b) {
  if (b.length >= 10 && b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33 && b[3] < 0xff && b[4] < 0xff &&
      (b[6] | b[7] | b[8] | b[9]) < 0x80) {
    const size = (b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9];
    return 10 + size + ((b[5] & 0x10) ? 10 : 0);
  }
  return 0;
}

function decodeText(bytes, enc) {
  try {
    if (enc === 1 || enc === 2) {
      let be = enc === 2, s = 0;
      if (enc === 1 && bytes.length >= 2) {
        if (bytes[0] === 0xfe && bytes[1] === 0xff) { be = true; s = 2; } else if (bytes[0] === 0xff && bytes[1] === 0xfe) s = 2;
      }
      return new TextDecoder(be ? 'utf-16be' : 'utf-16le').decode(bytes.subarray(s)).replace(/\0[\s\S]*$/, '');
    }
    return new TextDecoder(enc === 3 ? 'utf-8' : 'iso-8859-1').decode(bytes).replace(/\0[\s\S]*$/, '');
  } catch { return ''; }
}

/** Minimal ID3v2.3/2.4 reader: title, artist, album. Tolerant: never throws. */
export function readId3v2(b) {
  const tags = {};
  try {
    const total = id3v2Length(b);
    if (!total || b[3] < 3) return tags;
    let p = 10;
    if (b[5] & 0x40) {
      const ext = b[3] === 4 ? ((b[p] << 21) | (b[p + 1] << 14) | (b[p + 2] << 7) | b[p + 3]) : ((b[p] << 24 | b[p + 1] << 16 | b[p + 2] << 8 | b[p + 3]) + 4);
      p += ext;
    }
    while (p + 10 < Math.min(total, b.length)) {
      const id = String.fromCharCode(b[p], b[p + 1], b[p + 2], b[p + 3]);
      if (!/^[A-Z0-9]{4}$/.test(id)) break;
      const size = b[3] === 4 ? ((b[p + 4] << 21) | (b[p + 5] << 14) | (b[p + 6] << 7) | b[p + 7])
        : ((b[p + 4] << 24 | b[p + 5] << 16 | b[p + 6] << 8 | b[p + 7]) >>> 0);
      if (size <= 0 || p + 10 + size > b.length) break;
      const key = { TIT2: 'title', TPE1: 'artist', TALB: 'album' }[id];
      if (key) tags[key] = decodeText(b.subarray(p + 11, p + 10 + size), b[p + 10]).trim();
      p += 10 + size;
    }
  } catch { /* tolerated */ }
  return tags;
}

const u32 = (b, p) => ((b[p] << 24 | b[p + 1] << 16 | b[p + 2] << 8 | b[p + 3]) >>> 0);
const tag4 = (b, p) => String.fromCharCode(b[p] | 0, b[p + 1] | 0, b[p + 2] | 0, b[p + 3] | 0);

/** Look for a Xing/Info/VBRI metadata header inside the first frame at offset o. */
export function parseVbrHeader(b, o, h) {
  const base = o + 4 + (h.hasCrc ? 2 : 0) + h.sideInfoSize;
  const tag = tag4(b, base);
  if (tag === 'Xing' || tag === 'Info') {
    const flags = u32(b, base + 4);
    let p = base + 8;
    const out = { kind: tag, vbr: tag === 'Xing', frames: null, bytes: null, toc: null, lame: null };
    if (flags & 1) { out.frames = u32(b, p); p += 4; }
    if (flags & 2) { out.bytes = u32(b, p); p += 4; }
    if (flags & 4) { out.toc = b.subarray(p, p + 100); p += 100; }
    if (flags & 8) p += 4;
    const enc = tag4(b, p);
    if (/^(LAME|Lavf|Lavc|GOGO|L3\.9)/.test(enc) && p + 24 <= b.length) {
      const d = (b[p + 21] << 16 | b[p + 22] << 8 | b[p + 23]);
      out.lame = { encoder: String.fromCharCode(...b.subarray(p, p + 9)).replace(/[^\x20-\x7e]/g, ''), delay: d >>> 12, padding: d & 0xfff };
    }
    return out;
  }
  const v = o + 4 + 32;
  if (tag4(b, v) === 'VBRI') return { kind: 'VBRI', vbr: true, bytes: u32(b, v + 10), frames: u32(b, v + 14), toc: null, lame: null };
  return null;
}

/**
 * Scan a whole file into a frame index. Resynchronises over garbage, skips ID3v2/ID3v1 and the
 * Xing/Info/VBRI metadata frame. Throws Mp3Error when no playable Layer III audio is found.
 */
export function scanFile(b) {
  const end = b.length;
  const offsets = [], sizes = [], mdbs = [];
  let first = null, vbr = null, skippedBytes = 0, sawOtherLayer = false;
  let pos = id3v2Length(b);
  const same = (h, g) => g && g.versionBits === h.versionBits && g.sampleRate === h.sampleRate; // channel mode may change mid-stream
  const isTail = (p) => end - p < 4 || (b[p] === 0x54 && b[p + 1] === 0x41 && b[p + 2] === 0x47) || tag4(b, p) === 'APET' || tag4(b, p).startsWith('ID3');
  while (pos + 4 <= end) {
    if (b[pos] !== 0xff) { pos++; skippedBytes++; continue; }
    const raw = parseHeader(b, pos);
    if (raw && raw.layer !== 3) sawOtherLayer = true;
    const h = parseLayer3Header(b, pos);
    let ok = false;
    if (h && (!first || same(first, h))) {
      const next = pos + h.frameSize;
      if (next <= end) {
        // A frame is real if a valid frame follows it, if only a tag/EOF follows, or if it starts exactly where the previous
        // verified frame ended (that frame's own check already proved a header sits here); the last case keeps the final
        // frame before trailing garbage and the last good frame before a damaged region.
        const contiguous = offsets.length > 0 && pos === offsets[offsets.length - 1] + sizes[sizes.length - 1];
        ok = same(h, parseLayer3Header(b, next)) || isTail(next) || contiguous;
      }
    }
    if (!ok) { pos++; skippedBytes++; continue; }
    if (!first) {
      first = h;
      const v = parseVbrHeader(b, pos, h);
      if (v) { vbr = v; pos += h.frameSize; continue; }
    }
    const p = pos + 4 + (h.hasCrc ? 2 : 0);
    // Bytes skipped between two valid frames were (damaged) audio: keep the timeline by inserting silent placeholder frames.
    if (offsets.length > 0) {
      const gap = pos - (offsets[offsets.length - 1] + sizes[sizes.length - 1]);
      const ghosts = gap >= 8 ? Math.min(100, Math.round(gap / h.frameSize)) : 0;
      for (let g = 0; g < ghosts; g++) { offsets.push(pos); sizes.push(0); mdbs.push(0); }
    }
    offsets.push(pos); sizes.push(h.frameSize);
    mdbs.push(h.lsf ? b[p] : ((b[p] << 1) | (b[p + 1] >> 7)));
    pos += h.frameSize;
  }
  if (!first || offsets.length === 0) {
    if (sawOtherLayer) throw new Mp3Error('This is MPEG audio, but not Layer III (MP3). Layer I and II files are not supported.', 'unsupported');
    throw new Mp3Error(end === 0 ? 'The file is empty.' : 'This file does not contain MP3 audio (no valid MPEG audio frames were found).', 'not-mp3');
  }
  return {
    header: first, offsets: Uint32Array.from(offsets), sizes: Uint32Array.from(sizes), mdbs: Uint16Array.from(mdbs),
    vbrHeader: vbr, skippedBytes, id3: readId3v2(b),
  };
}
