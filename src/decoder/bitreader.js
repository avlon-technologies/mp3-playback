export class BitReader {
  constructor(buf) { this.buf = buf; this.pos = 0; }
  bit() { const p = this.pos++; return ((this.buf[p >> 3] | 0) >> (7 - (p & 7))) & 1; }
  bits(n) {
    let v = 0;
    while (n > 0) {
      const avail = 8 - (this.pos & 7), take = n < avail ? n : avail;
      v = (v << take) | (((this.buf[this.pos >> 3] | 0) >> (avail - take)) & ((1 << take) - 1));
      this.pos += take; n -= take;
    }
    return v;
  }
}
