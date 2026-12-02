# mp3-playback

Open a local MP3, hear it, pause it, resume where you left off, and seek to another point. The MP3 decoder and the playback engine are written from scratch
in JavaScript (`src/decoder`); the browser is used only for file access, UI and PCM output (AudioWorklet). No `decodeAudioData`, no `<audio>` element, no media framework, no third-party decoder.

![player](design/screens/desktop-dark-2-playing.png)

## Run it

Requires a recent Node (developed and tested on Node 24) and a Chromium-based browser (tested on Chrome, Windows 11).

```
node server.mjs            # then open http://localhost:8731/
```

Choose a file, or drop one on the page. Space plays/pauses, the arrow keys move 5 s, Home goes to the start, the waveform is the seek bar.

**Volume**: a slider under the transport buttons, remembered in the browser. At 100% the decoded samples are untouched.

**Spectrum analyzer**: in its own box under the player, shown and hidden with the "Show analyzer" button. 32 bars from 20 Hz to 20 kHz with falling peak caps, showing what is handed to the audio device (after the equalizer; the volume setting is added back so the bars do not shrink when you turn it down). The analysis is the app's own FFT (`web/spectrum.js`) over samples from the output tap, not a browser analyser node.

**Equalizer**: in its own box under the player, shown and hidden with the "Show equalizer" button (hiding it does not switch it off). Ten bands (31 Hz to 16 kHz, ±12 dB) with presets: Flat, Soft Rock, Rock, Classical, Pop, Jazz, Dance, Hip-Hop, Acoustic, Vocal, Bass Boost and Treble Boost. Moving a slider makes a custom setting (double-click a slider to zero it); the setting is remembered in the browser. The filters are the app's own (peaking biquads in `web/pcm-worklet.js`); Flat is an exact bypass, and boosts are given headroom so that they cannot clip, which makes boosted presets somewhat quieter than Flat.

## What it supports

MPEG-1/2/2.5 Layer III, mono / stereo / joint stereo (mid-side; intensity implemented, see limits) / dual channel, CBR and VBR (Xing/Info/VBRI), 8-48 kHz, ID3v2/ID3v1 tags skipped (title and artist shown),
LAME gapless trimming. Layer I/II and non-MP3 files are refused with a clear message; corrupt frames are concealed and playback continues.

## Architecture

Diagrams of the structure, the behaviour and the equalizer, drawn from the Continuum model that the Architect maintains in `continuum/`:

- [Structure](continuum/diagrams/01-structure.png): the parts (UI, Player, decoder worker, overview worker, output worklet, decoder) and who owns what.
- [Behaviour](continuum/diagrams/02-behavior.png): open, play, pause, resume, seek, end of track, opening a second file during playback, and the bad-file case.
- [Equalizer](continuum/diagrams/03-equalizer.png): where the equalizer sits between decoding and what is heard, who owns its settings, and how it works with volume, pause, seek and the spectrum analyzer.
- [Review notes and known limits](continuum/diagrams/README.md), written by the Architect. The `.svg` files next to the PNGs are the editable sources.

## Promo

[`docs/demo/promo.mp4`](docs/demo/promo.mp4) (82 s, narrated; beat 2 is a recording of the real app), [captions](docs/demo/captions.vtt), [transcript](docs/demo/transcript.md), [storyboard](docs/demo/storyboard.md), [how it is built and reviewed](docs/demo/README.md).

## Verification (read `docs/VERIFICATION.md`)

- Decoder vs ffmpeg's decoder on 38 files (generated with LAME, real recordings, ISO-style conformance streams): worst max error 8.6e-6, worst SNR 113 dB; all meet the ISO 11172-4 full-accuracy bounds. Table per file in the report.
- 33 journey checks through the real UI (pause/resume/seek/end/second file/recovery) in Chrome, measured on the audio tap; WASAPI loopback of the real sound device correlates 0.97-0.98 with the reference.
- Not verified: that a person heard it. The Claude-in-Chrome extension was unavailable, so Playwright stood in for it (labelled in the report).

```
python tools/make-testdata.py      # generated MP3s (needs ffmpeg with libmp3lame, see tools/make-testdata.py)
node tools/fetch-testdata.mjs      # real recordings + ISO-style vectors (test data only)
node tools/make-badfiles.mjs       # recovery fixtures
npm test                           # decoder unit tests
node tools/compare.mjs testdata/generated/*.mp3   # PCM comparison against ffmpeg (test-only reference)
node server.mjs --test-hooks &  node tools/e2e/journey.mjs   # UI journey (Playwright + Chrome)
node tools/report.mjs              # regenerate docs/VERIFICATION.md from docs/evidence/
```

ffmpeg is used only as a test reference/encoder (put the binary at `.tools/ffmpeg.exe` or pass `--ffmpeg`); it is never on the playback path.

## Layout

| path | what |
|---|---|
| `src/decoder/` | the from-scratch decoder: `header.js` (frames, tags, resync), `decoder.js` (Layer III), `tables*.js`, `mp3file.js` (index, seek, gapless, concealment) |
| `web/` | UI (`index.html`, `app.css`, `app.js`), `player.js` (engine control), `decoder-worker.js`, `overview-worker.js`, `pcm-worklet.js` (PCM output, equalizer filters + output tap), `equalizer.js` (bands and presets), `spectrum.js` (FFT for the analyzer) |
| `server.mjs` | static server, optional `--test-hooks` for the verification harness |
| `tools/` | comparison harness, test-data scripts, E2E journey, loopback recording, report generator |
| `docs/VERIFICATION.md`, `docs/evidence/` | verification report and raw measurements |
| `design/` | design notes and screens |
| `continuum/` | architecture model maintained by the Continuum Architect |

## Known limits

See "Known gaps" in `docs/VERIFICATION.md`. Headlines: MPEG-2 intensity stereo disagrees with one reference (ffmpeg agrees with us); MPEG-1 intensity stereo is implemented but no test file exercises it; Chromium-based browsers only (AudioWorklet).
