// Equalizer settings shared by the Player and the UI: the ten band centres and the named presets.
// The filtering itself is done sample by sample in web/pcm-worklet.js (our own biquads; no platform filter node).

export const EQ_BANDS = [31.25, 62.5, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]; // Hz, one octave apart
export const EQ_MAX_DB = 12;

// Gains in dB per band, low to high.
export const EQ_PRESETS = [
  { id: 'flat', name: 'Flat', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'soft-rock', name: 'Soft Rock', gains: [3, 3, 2, 0, -2, -3, -2, 0, 2, 4] },
  { id: 'rock', name: 'Rock', gains: [5, 4, -2, -4, -2, 2, 4, 5, 5, 5] },
  { id: 'classical', name: 'Classical', gains: [0, 0, 0, 0, 0, 0, -3, -3, -3, -5] },
  { id: 'pop', name: 'Pop', gains: [-1, 2, 4, 4, 3, 0, -1, -1, -1, -1] },
  { id: 'jazz', name: 'Jazz', gains: [3, 2, 1, 2, -2, -2, 0, 1, 3, 4] },
  { id: 'dance', name: 'Dance', gains: [6, 5, 2, 0, 0, -3, -4, -4, 0, 0] },
  { id: 'hip-hop', name: 'Hip-Hop', gains: [5, 4, 1, 3, -1, -1, 1, -1, 2, 3] },
  { id: 'acoustic', name: 'Acoustic', gains: [4, 4, 3, 1, 2, 2, 3, 3, 3, 2] },
  { id: 'vocal', name: 'Vocal', gains: [-2, -3, -2, 1, 3, 4, 3, 1, 0, -2] },
  { id: 'bass-boost', name: 'Bass Boost', gains: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0] },
  { id: 'treble-boost', name: 'Treble Boost', gains: [0, 0, 0, 0, 0, 1, 2, 4, 5, 6] },
];

const clampDb = (v) => { v = Number(v); return Number.isFinite(v) ? Math.max(-EQ_MAX_DB, Math.min(EQ_MAX_DB, Math.round(v * 2) / 2)) : 0; };

/** Resolve a request ({preset} or {gains}) to a full setting {preset, gains}. Gains that equal a preset are named as that preset;
 *  anything else is 'custom'. Unknown presets and malformed gains fall back to flat. */
export function resolveEqualizer(req = {}) {
  let gains = null;
  if (Array.isArray(req.gains) && req.gains.length === EQ_BANDS.length) gains = req.gains.map(clampDb);
  else { const p = EQ_PRESETS.find((x) => x.id === req.preset) || EQ_PRESETS[0]; gains = p.gains.slice(); }
  const match = EQ_PRESETS.find((p) => p.gains.every((g, i) => g === gains[i]));
  return { preset: match ? match.id : 'custom', gains };
}
