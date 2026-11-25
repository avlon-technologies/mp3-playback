// Decoder worker: owns the MP3 bytes and our from-scratch decoder (src/decoder). Platform decoders are never used.
import { Mp3File } from '/src/decoder/mp3file.js';

let file = null;
let reader = null;

function describe(f) {
  return {
    version: f.header.version, layer: 3, sampleRate: f.sampleRate, channels: f.channels, modeName: f.modeName,
    vbr: f.vbr, bitrateKbps: f.bitrateKbps, minBitrate: f.minBitrate, maxBitrate: f.maxBitrate,
    frameCount: f.frameCount, totalSamples: f.totalSamples, duration: f.duration, id3: f.id3,
    gapless: f.skipStart > 0, encoder: f.vbrHeader && f.vbrHeader.lame ? f.vbrHeader.lame.encoder : null,
    samplesPerFrame: f.samplesPerFrame, skipStart: f.skipStart, skippedBytes: f.index.skippedBytes, truncated: f.truncated, tagKind: f.vbrHeader ? f.vbrHeader.kind : null,
  };
}

self.onmessage = (e) => {
  const m = e.data;
  try {
    if (m.type === 'open') {
      file = new Mp3File(new Uint8Array(m.buffer));
      reader = file.createReader();
      reader.seek(0);
      self.postMessage({ type: 'opened', id: m.id, info: describe(file) });
    } else if (m.type === 'seek') {
      reader.seek(m.sample);
      self.postMessage({ type: 'seeked', epoch: m.epoch });
    } else if (m.type === 'read') {
      const r = reader.read(m.frames);
      const l = r.channels[0].slice(), rr = r.channels[1] ? r.channels[1].slice() : null;
      self.postMessage({ type: 'chunk', epoch: m.epoch, start: r.start, l, r: rr, done: r.done, concealed: reader.errors }, rr ? [l.buffer, rr.buffer] : [l.buffer]);
    }
  } catch (err) {
    self.postMessage({ type: 'error', id: m.id, epoch: m.epoch, code: err.code || 'internal', message: err.message || String(err) });
  }
};
