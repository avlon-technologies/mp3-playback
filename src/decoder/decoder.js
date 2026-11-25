// MPEG-1/2/2.5 Layer III frame decoder, written from the ISO/IEC 11172-3 and 13818-3 algorithms.
// Pipeline per granule/channel: side info -> scalefactors -> Huffman -> requantise -> stereo ->
// reorder (short blocks) -> alias reduction -> IMDCT + overlap-add -> frequency inversion -> polyphase synthesis.
import { BitReader } from './bitreader.js';
import { Mp3Error } from './header.js';
import {
  SFB_LONG, SFB_SHORT, PRETAB, SLEN1, SLEN2, LSF_NSFB, BIG_TABLES, QUAD_TREES, POW43, IS_RATIO,
  ALIAS_CS, ALIAS_CA, WIN_LONG, WIN_START, WIN_STOP, WIN_SHORT, COS36, COS12, SYNTH_N, SYNTH_D,
} from './tables.js';

const SQRT1_2 = Math.SQRT1_2;

function decodeSymbol(tree, br) {
  let node = 0;
  for (;;) {
    const v = tree[node * 2 + br.bit()];
    if (v < 0) return -v - 1;
    if (v === 0) throw new Mp3Error('invalid Huffman code');
    node = v;
  }
}

function newGranuleInfo() {
  return {
    part23: 0, bigValues: 0, globalGain: 0, sfCompress: 0, windowSwitching: false, blockType: 0, mixed: false,
    tableSelect: [0, 0, 0], subblockGain: [0, 0, 0], region0: 0, region1: 0, preflag: 0, scalefacScale: 0, count1Table: 0, short: false,
  };
}

/** Band layout (stream order) for a granule, used by intensity stereo. Cached per sample rate / block class. */
const bandCache = new Map();
function bandsFor(rate, short, mixed) {
  const key = rate * 4 + (short ? (mixed ? 2 : 1) : 0);
  let b = bandCache.get(key);
  if (b) return b;
  const L = SFB_LONG[rate], S = SFB_SHORT[rate];
  b = []; // {start, width, group, sf: index into sf array (l: sfb, s: sfb*3+w), isShort}
  if (!short) {
    for (let sfb = 0; sfb < 22; sfb++) b.push({ start: L[sfb], width: L[sfb + 1] - L[sfb], group: 0, sf: Math.min(sfb, 20), isShort: false });
  } else {
    let firstShort = 0;
    if (mixed) {
      const bound = S[3] * 3;
      let n = 0; while (L[n] < bound) n++;
      for (let sfb = 0; sfb < n; sfb++) b.push({ start: L[sfb], width: L[sfb + 1] - L[sfb], group: 0, sf: Math.min(sfb, 20), isShort: false });
      firstShort = 3;
    }
    for (let sfb = firstShort; sfb < 13; sfb++) {
      const w = S[sfb + 1] - S[sfb];
      for (let win = 0; win < 3; win++) b.push({ start: S[sfb] * 3 + win * w, width: w, group: 1 + win, sf: Math.min(sfb, 11) * 3 + win, isShort: true });
    }
  }
  bandCache.set(key, b);
  return b;
}

export class Mp3Decoder {
  constructor() {
    this.isq = [new Int32Array(576), new Int32Array(576)];
    this.xr = [new Float64Array(576), new Float64Array(576)];
    this.sfL = [new Int32Array(23), new Int32Array(23)];
    this.sfS = [new Int32Array(39), new Int32Array(39)];
    this.sfPrev = [new Int32Array(23), new Int32Array(23)];
    this.sb = new Float64Array(576); // time-domain subband samples [slot][sb] for one channel-granule
    this.tmp = new Float64Array(576);
    this.imdctOut = new Float64Array(36);
    this.reset();
  }

  reset() {
    this.reservoir = new Uint8Array(0);
    this.overlap = [new Float64Array(576), new Float64Array(576)];
    this.v = [new Float64Array(1024), new Float64Array(1024)];
    this.lastError = null;
  }

  /**
   * Decode one frame. `frame` holds the complete frame bytes (header included), `h` is its parsed header.
   * Returns one Float32Array per channel (samplesPerFrame each, full scale = +-1.0). Never throws: a frame that cannot be
   * decoded is concealed with silence and reported through `this.lastError`.
   */
  decodeFrame(frame, h) {
    const nch = h.channels, spf = h.samplesPerFrame;
    const out = [];
    for (let c = 0; c < nch; c++) out.push(new Float32Array(spf));
    this.lastError = null;
    const sideStart = 4 + (h.hasCrc ? 2 : 0);
    const mainStart = sideStart + h.sideInfoSize;
    let mainData = frame.subarray(Math.min(mainStart, frame.length), frame.length);
    try {
      if (frame.length < mainStart) throw new Mp3Error('truncated frame');
      const side = this.parseSideInfo(frame, sideStart, h);
      const res = this.reservoir;
      if (side.mainDataBegin > res.length) {
        throw new Mp3Error('bit reservoir underflow (previous frame data missing)');
      }
      const buf = new Uint8Array(side.mainDataBegin + mainData.length);
      buf.set(res.subarray(res.length - side.mainDataBegin), 0);
      buf.set(mainData, side.mainDataBegin);
      this.decodeGranules(buf, side, h, out);
    } catch (e) {
      this.lastError = e instanceof Mp3Error ? e.message : 'decoder fault: ' + (e && e.message);
      for (const o of out) o.fill(0);
      for (const o of this.overlap) o.fill(0);
    } finally {
      // Update the bit reservoir with this frame's main data (max 511 bytes can be referenced).
      const res = this.reservoir;
      const all = new Uint8Array(res.length + mainData.length);
      all.set(res, 0); all.set(mainData, res.length);
      const merged = all.slice(Math.max(0, all.length - 511));
      this.reservoir = merged;
    }
    return out;
  }

  /** Output for a gap of unreadable bytes: silence, and forget bit-reservoir/filterbank history (they are meaningless now). */
  concealGap(h) {
    this.reservoir = new Uint8Array(0);
    for (const o of this.overlap) o.fill(0);
    for (const v of this.v) v.fill(0);
    this.lastError = 'damaged or missing frame';
    const out = [];
    for (let c = 0; c < h.channels; c++) out.push(new Float32Array(h.samplesPerFrame));
    return out;
  }

  parseSideInfo(f, off, h) {
    const br = new BitReader(f);
    br.pos = off * 8;
    const nch = h.channels, ngr = h.lsf ? 1 : 2;
    const side = { mainDataBegin: 0, scfsi: [[0, 0, 0, 0], [0, 0, 0, 0]], gr: [] };
    side.mainDataBegin = br.bits(h.lsf ? 8 : 9);
    br.bits(h.lsf ? (nch === 1 ? 1 : 2) : (nch === 1 ? 5 : 3)); // private bits
    if (!h.lsf) for (let ch = 0; ch < nch; ch++) for (let b = 0; b < 4; b++) side.scfsi[ch][b] = br.bit();
    for (let gr = 0; gr < ngr; gr++) {
      const row = [];
      for (let ch = 0; ch < nch; ch++) {
        const g = newGranuleInfo();
        g.part23 = br.bits(12);
        g.bigValues = br.bits(9);
        g.globalGain = br.bits(8);
        g.sfCompress = br.bits(h.lsf ? 9 : 4);
        g.windowSwitching = br.bit() === 1;
        if (g.windowSwitching) {
          g.blockType = br.bits(2);
          g.mixed = br.bit() === 1;
          g.tableSelect[0] = br.bits(5); g.tableSelect[1] = br.bits(5);
          for (let i = 0; i < 3; i++) g.subblockGain[i] = br.bits(3);
          if (g.blockType === 0) throw new Mp3Error('invalid block type with window switching');
          g.short = g.blockType === 2;
          g.rawMixed = g.mixed; if (!g.short) g.mixed = false;
        } else {
          for (let i = 0; i < 3; i++) g.tableSelect[i] = br.bits(5);
          g.region0 = br.bits(4); g.region1 = br.bits(3);
        }
        g.preflag = h.lsf ? 0 : br.bit();
        g.scalefacScale = br.bit();
        g.count1Table = br.bit();
        if (g.bigValues > 288) throw new Mp3Error('invalid big_values');
        row.push(g);
      }
      side.gr.push(row);
    }
    return side;
  }

  decodeGranules(buf, side, h, out) {
    const nch = h.channels, ngr = h.lsf ? 1 : 2, rate = h.sampleRate;
    const br = new BitReader(buf);
    let partStart = 0;
    const totalBits = buf.length * 8;
    const intensity = h.mode === 1 && (h.modeExt & 1) === 1;
    const ms = h.mode === 1 && (h.modeExt & 2) === 2;
    for (let gr = 0; gr < ngr; gr++) {
      const gis = side.gr[gr];
      for (let ch = 0; ch < nch; ch++) {
        const gi = gis[ch];
        const end = partStart + gi.part23;
        if (end > totalBits) throw new Mp3Error('granule data extends past available main data');
        br.pos = partStart;
        const isIntensityCh = intensity && ch === 1;
        if (gi.part23 === 0) {
          // Empty granule: no scalefactors and no Huffman data are present (all lines are zero).
          this.isq[ch].fill(0); this.sfL[ch].fill(0); this.sfS[ch].fill(0);
          if (gr === 0) this.sfPrev[ch].fill(0);
        } else {
          this.readScalefactors(br, gi, gr, ch, side, h, isIntensityCh);
          this.readHuffman(br, gi, this.isq[ch], end, rate);
        }
        this.requantize(gi, ch, h);
        partStart = end;
      }
      if (nch === 2 && (ms || intensity)) this.stereo(gis, h, ms, intensity);
      for (let ch = 0; ch < nch; ch++) {
        const gi = gis[ch];
        const xr = this.xr[ch];
        if (gi.short) this.reorder(xr, gi, rate);
        else this.antialias(xr, gi.short ? 1 : 31);
        if (gi.short && gi.mixed) this.antialias(xr, 1);
        this.imdct(xr, gi, ch);
        this.synthesize(ch, out[ch], gr * 576);
      }
    }
  }

  readScalefactors(br, gi, gr, ch, side, h, isIntensityCh) {
    const sfL = this.sfL[ch], sfS = this.sfS[ch];
    sfL.fill(0); sfS.fill(0);
    if (!h.lsf) {
      const s1 = SLEN1[gi.sfCompress], s2 = SLEN2[gi.sfCompress];
      if (gi.short) {
        if (gi.mixed) {
          for (let sfb = 0; sfb < 8; sfb++) sfL[sfb] = br.bits(s1);
          for (let sfb = 3; sfb < 12; sfb++) { const n = sfb < 6 ? s1 : s2; for (let w = 0; w < 3; w++) sfS[sfb * 3 + w] = br.bits(n); }
        } else {
          for (let sfb = 0; sfb < 12; sfb++) { const n = sfb < 6 ? s1 : s2; for (let w = 0; w < 3; w++) sfS[sfb * 3 + w] = br.bits(n); }
        }
      } else {
        const groups = [[0, 6, s1], [6, 11, s1], [11, 16, s2], [16, 21, s2]];
        for (let g = 0; g < 4; g++) {
          const [a, b, n] = groups[g];
          if (gr === 1 && side.scfsi[ch][g]) for (let i = a; i < b; i++) sfL[i] = this.sfPrev[ch][i];
          else for (let i = a; i < b; i++) sfL[i] = n ? br.bits(n) : 0;
        }
      }
      if (gr === 0) this.sfPrev[ch].set(sfL);
      return;
    }
    // MPEG-2 / 2.5 (LSF)
    let sc = gi.sfCompress, tab, slen = [0, 0, 0, 0];
    if (isIntensityCh) {
      sc >>= 1;
      if (sc < 180) { slen = [Math.floor(sc / 36), Math.floor((sc % 36) / 6), (sc % 36) % 6, 0]; tab = 3; }
      else if (sc < 244) { sc -= 180; slen = [(sc & 63) >> 4, (sc & 15) >> 2, sc & 3, 0]; tab = 4; }
      else { sc -= 244; slen = [Math.floor(sc / 3), sc % 3, 0, 0]; tab = 5; }
    } else if (sc < 400) { slen = [(sc >> 4) / 5 | 0, (sc >> 4) % 5, (sc & 15) >> 2, sc & 3]; tab = 0; }
    else if (sc < 500) { sc -= 400; slen = [(sc >> 2) / 5 | 0, (sc >> 2) % 5, sc & 3, 0]; tab = 1; }
    else { sc -= 500; slen = [(sc / 3) | 0, sc % 3, 0, 0]; tab = 2; gi.preflag = 1; }
    const cls = gi.short ? (gi.mixed ? 2 : 1) : 0;
    const nsfb = LSF_NSFB[tab][cls];
    const vals = [];
    for (let p = 0; p < 4; p++) for (let i = 0; i < nsfb[p]; i++) vals.push(slen[p] ? br.bits(slen[p]) : 0);
    if (!gi.short) for (let i = 0; i < 21 && i < vals.length; i++) sfL[i] = vals[i];
    else if (!gi.mixed) for (let i = 0; i < vals.length && i < 36; i++) sfS[i] = vals[i];
    else {
      for (let i = 0; i < 6; i++) sfL[i] = vals[i];
      for (let i = 6; i < vals.length; i++) { const n = i - 6; sfS[(3 + Math.floor(n / 3)) * 3 + n % 3] = vals[i]; }
    }
  }

  readHuffman(br, gi, is, endBit, rate) {
    is.fill(0);
    const L = SFB_LONG[rate];
    const bigEnd = Math.min(gi.bigValues * 2, 576);
    let r0, r1;
    if (gi.windowSwitching) {
      r0 = gi.short ? (rate === 8000 ? 72 : 36) : L[8];
      r1 = 576;
    } else {
      r0 = L[Math.min(gi.region0 + 1, 22)];
      r1 = L[Math.min(gi.region0 + gi.region1 + 2, 22)];
    }
    const bounds = [Math.min(r0, bigEnd), Math.min(Math.max(r1, r0), bigEnd), bigEnd];
    let i = 0;
    for (let region = 0; region < 3; region++) {
      const stop = bounds[region];
      const table = BIG_TABLES[gi.tableSelect[region]];
      if (stop <= i) continue;
      if (table === undefined) throw new Mp3Error('invalid Huffman table selection');
      if (table === null) { i = stop; continue; }
      const { tree, linbits } = table;
      while (i < stop) {
        const sym = decodeSymbol(tree, br);
        let x = sym >> 4, y = sym & 15;
        if (linbits && x === 15) x += br.bits(linbits);
        if (x && br.bit()) x = -x;
        if (linbits && y === 15) y += br.bits(linbits);
        if (y && br.bit()) y = -y;
        is[i++] = x; is[i++] = y;
      }
      if (br.pos > endBit) throw new Mp3Error('Huffman data overran granule');
    }
    const qtree = QUAD_TREES[gi.count1Table];
    let lastQuad = -1;
    while (i <= 572 && br.pos < endBit) {
      const sym = decodeSymbol(qtree, br);
      const q = ((sym >> 4) << 2) | (sym & 15);
      lastQuad = i;
      for (let k = 0; k < 4; k++) {
        const nz = (q >> (3 - k)) & 1;
        if (nz) is[i + k] = br.bit() ? -1 : 1;
      }
      i += 4;
    }
    if (br.pos > endBit && lastQuad >= 0) for (let k = 0; k < 4; k++) is[lastQuad + k] = 0; // final quad overran the granule
  }

  requantize(gi, ch, h) {
    const is = this.isq[ch], xr = this.xr[ch];
    const rate = h.sampleRate;
    const L = SFB_LONG[rate], S = SFB_SHORT[rate];
    const mult = gi.scalefacScale ? 1 : 0.5;
    const sfL = this.sfL[ch], sfS = this.sfS[ch];
    const gain = gi.globalGain - 210;
    xr.fill(0);
    const q = (v, e) => {
      if (v === 0) return 0;
      const a = v < 0 ? -v : v;
      const m = (a < POW43.length ? POW43[a] : Math.pow(a, 4 / 3)) * Math.pow(2, e);
      return v < 0 ? -m : m;
    };
    if (!gi.short || gi.mixed) {
      const nLong = gi.short ? (() => { const b = SFB_SHORT[rate][3] * 3; let n = 0; while (L[n] < b) n++; return n; })() : 22;
      for (let sfb = 0; sfb < nLong; sfb++) {
        const sf = sfb < 21 ? sfL[sfb] : 0;
        const e = gain / 4 - mult * (sf + (gi.preflag ? PRETAB[sfb] : 0));
        for (let k = L[sfb]; k < L[sfb + 1]; k++) xr[k] = q(is[k], e);
      }
    }
    if (gi.short) {
      for (let sfb = gi.mixed ? 3 : 0; sfb < 13; sfb++) {
        const w = S[sfb + 1] - S[sfb];
        for (let win = 0; win < 3; win++) {
          const sf = sfb < 12 ? sfS[sfb * 3 + win] : 0;
          const e = (gain - 8 * gi.subblockGain[win]) / 4 - mult * sf;
          const base = S[sfb] * 3 + win * w;
          for (let k = 0; k < w; k++) xr[base + k] = q(is[base + k], e);
        }
      }
    }
  }

  stereo(gis, h, ms, intensity) {
    const xr0 = this.xr[0], xr1 = this.xr[1];
    const gi1 = gis[1], rate = h.sampleRate;
    const bands = bandsFor(rate, gi1.short, gi1.short && gi1.mixed);
    const isBand = new Uint8Array(bands.length); // 1 = intensity band
    const ratioL = new Float64Array(bands.length), ratioR = new Float64Array(bands.length);
    if (intensity) {
      // highest non-zero band per group in the right channel
      const lastNz = [-1, -1, -1, -1];
      for (let bi = 0; bi < bands.length; bi++) {
        const b = bands[bi];
        for (let k = b.start; k < b.start + b.width; k++) if (xr1[k] !== 0) { lastNz[b.group] = bi; break; }
      }
      if (gi1.short && gi1.mixed && (lastNz[1] >= 0 || lastNz[2] >= 0 || lastNz[3] >= 0)) {
        let lastLong = -1; for (let bi = 0; bi < bands.length; bi++) if (bands[bi].group === 0) lastLong = bi;
        lastNz[0] = lastLong;
      }
      const sfIs = gi1.short ? this.sfS[1] : this.sfL[1];
      const isScale = gi1.sfCompress & 1;
      for (let bi = 0; bi < bands.length; bi++) {
        const b = bands[bi];
        if (bi <= lastNz[b.group]) continue;
        const sfIndex = b.isShort ? b.sf : b.sf;
        const pos = (b.isShort ? this.sfS[1] : this.sfL[1])[sfIndex];
        if (!h.lsf) {
          if (pos >= 7) continue; // illegal position: not intensity coded
          isBand[bi] = 1;
          const r = IS_RATIO[pos];
          ratioL[bi] = r / (1 + r); ratioR[bi] = 1 / (1 + r);
        } else {
          // Positions >= 16 are treated as "not intensity coded". This follows ffmpeg (the reference decoder); the ISO-style
          // vectors l3-test45/46 disagree with it for such bands (documented in docs/VERIFICATION.md).
          if (pos >= 16) continue;
          isBand[bi] = 1;
          const i0 = isScale ? Math.SQRT1_2 : Math.pow(2, -0.25);
          if (pos === 0) { ratioL[bi] = 1; ratioR[bi] = 1; }
          else if (pos & 1) { ratioL[bi] = Math.pow(i0, (pos + 1) >> 1); ratioR[bi] = 1; }
          else { ratioL[bi] = 1; ratioR[bi] = Math.pow(i0, pos >> 1); }
        }
        void sfIs;
      }
    }
    const covered = new Uint8Array(576);
    for (let bi = 0; bi < bands.length; bi++) {
      const b = bands[bi];
      for (let k = b.start; k < b.start + b.width; k++) {
        covered[k] = 1;
        if (isBand[bi]) { const m = xr0[k]; xr0[k] = m * ratioL[bi]; xr1[k] = m * ratioR[bi]; }
        else if (ms) { const m = xr0[k], s = xr1[k]; xr0[k] = (m + s) * SQRT1_2; xr1[k] = (m - s) * SQRT1_2; }
      }
    }
    if (ms) for (let k = 0; k < 576; k++) if (!covered[k]) { const m = xr0[k], s = xr1[k]; xr0[k] = (m + s) * SQRT1_2; xr1[k] = (m - s) * SQRT1_2; }
  }

  reorder(xr, gi, rate) {
    const S = SFB_SHORT[rate];
    const tmp = this.tmp;
    tmp.set(xr);
    for (let sfb = gi.mixed ? 3 : 0; sfb < 13; sfb++) {
      const start = S[sfb], w = S[sfb + 1] - start;
      for (let win = 0; win < 3; win++) for (let i = 0; i < w; i++) xr[(start + i) * 3 + win] = tmp[start * 3 + win * w + i];
    }
  }

  antialias(xr, boundaries) {
    for (let sb = 1; sb <= boundaries; sb++) {
      for (let i = 0; i < 8; i++) {
        const lo = 18 * sb - 1 - i, hi = 18 * sb + i;
        const a = xr[lo], b = xr[hi];
        xr[lo] = a * ALIAS_CS[i] - b * ALIAS_CA[i];
        xr[hi] = b * ALIAS_CS[i] + a * ALIAS_CA[i];
      }
    }
  }

  imdct(xr, gi, ch) {
    const sbOut = this.sb, overlap = this.overlap[ch], y = this.imdctOut;
    for (let sb = 0; sb < 32; sb++) {
      const base = sb * 18;
      let nonzero = false;
      for (let k = 0; k < 18; k++) if (xr[base + k] !== 0) { nonzero = true; break; }
      const o = sb * 18;
      if (!nonzero) {
        for (let i = 0; i < 18; i++) { sbOut[o + i] = overlap[o + i]; overlap[o + i] = 0; }
      } else {
        const bt = gi.windowSwitching && !(gi.rawMixed && sb < 2) ? gi.blockType : 0; // mixed flag also selects the normal window for subbands 0-1 on start/stop blocks
        if (bt === 2) {
          y.fill(0);
          for (let w = 0; w < 3; w++) {
            for (let i = 0; i < 12; i++) {
              let s = 0;
              for (let k = 0; k < 6; k++) s += xr[base + 3 * k + w] * COS12[i * 6 + k];
              y[6 + 6 * w + i] += s * WIN_SHORT[i];
            }
          }
        } else {
          const win = bt === 1 ? WIN_START : bt === 3 ? WIN_STOP : WIN_LONG;
          for (let i = 0; i < 36; i++) {
            let s = 0;
            for (let k = 0; k < 18; k++) s += xr[base + k] * COS36[i * 18 + k];
            y[i] = s * win[i];
          }
        }
        for (let i = 0; i < 18; i++) { sbOut[o + i] = y[i] + overlap[o + i]; overlap[o + i] = y[i + 18]; }
      }
      // frequency inversion: odd time samples of odd subbands
      if (sb & 1) for (let i = 1; i < 18; i += 2) sbOut[o + i] = -sbOut[o + i];
    }
  }

  synthesize(ch, out, outOffset) {
    const v = this.v[ch], sbOut = this.sb;
    const s = new Float64Array(32);
    for (let t = 0; t < 18; t++) {
      for (let sb = 0; sb < 32; sb++) s[sb] = sbOut[sb * 18 + t];
      v.copyWithin(64, 0, 960);
      for (let i = 0; i < 64; i++) {
        let sum = 0; const n = i * 32;
        for (let k = 0; k < 32; k++) sum += SYNTH_N[n + k] * s[k];
        v[i] = sum;
      }
      const o = outOffset + t * 32;
      for (let j = 0; j < 32; j++) {
        let sum = 0;
        for (let i = 0; i < 8; i++) sum += SYNTH_D[j + 64 * i] * v[128 * i + j] + SYNTH_D[j + 64 * i + 32] * v[128 * i + 96 + j];
        out[o + j] = sum;
      }
    }
  }
}
