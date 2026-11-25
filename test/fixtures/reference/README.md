# Reference PCM for the committed fixtures

Full-length reference decodes of every MP3 in `test/fixtures/`, so the decoder-correctness requirement
(`DecoderMatchesReference`; method and threshold in `docs/VERIFICATION.md` §1: max abs error ≤ 2^-14 **and** SNR ≥ 90 dB on
every file, against ffmpeg's `mp3float`) can be **executed** on a clean checkout instead of re-reported from a past
measurement.

## Why this commit exists

At `c80076d` a clean checkout held a full reference for 1 of the 6 fixtures (`fx_mono_24k_cbr32.ref.s16`, 16-bit only).
For the other 5 fixtures it held only `head` (the first 1024 samples, 16-bit) and `blockRms`, which test a weaker property
than the requirement states. The `measured` values in `reference-metrics.json` are numbers measured at generation time.
They are not observations of any later commit.
- The owner approved adding this reference as one dedicated commit after `c80076d` (continuum-architecture prompt 079).
- The claim and its threshold are not narrowed.
- `c80076d` stays the preserved baseline.

## Provenance and independence

- **Decoder:** ffmpeg `mp3float`. This is a decoder independent of `src/`, and it is test-only and never shipped.
  `tools/make-reference-pcm.mjs` imports nothing from `src/`.
- **Invocation:** the same one the reported result used (`tools/make-reference-metrics.mjs`):
  `ffmpeg -v error -c:a mp3float -f mp3 -i <fixture> -f f32le -`.
- **Format:** interleaved 32-bit float at the native rate and channel count, with no resampling and no dither. 32-bit
  float matches the method's primary float comparison. A 16-bit reference would add its own quantization noise against a
  90 dB threshold.
- `MANIFEST.json` records the ffmpeg version line, the SHA-256 of the binary used, and the SHA-256 of every input
  fixture and every output.
- Regenerating twice gives byte-identical output.

## Corroboration

| Check | Result | What it can and cannot confirm |
|---|---|---|
| `node tools/check-reference-pcm.mjs`: against reference evidence committed **before** this commit, at `c80076d` | For every fixture: the channel count and the gapless length (audio frames × samples per frame − encoder delay − end padding, from the fixture's own headers and LAME tag) equal the reference's. Per fixture that the earlier evidence covers: identical sample count; `head` identical (1024 samples per channel, rounded half up as that tool did); `blockRms` within 5e-9 relative; `fx_mono_24k_cbr32` equal to the earlier `.ref.s16` sample for sample (rounded half to even and clipped, as ffmpeg's `pcm_s16le` does) | Agreement with the earlier evidence across every sample it covers. It runs without ffmpeg and without `src/`. |
| A second decoder: ffmpeg's fixed-point `mp3` against this reference | Equal length on all 6 fixtures (7 with the stereo fixture below, same range). Max abs difference 3.27e-5 to 3.35e-5, that is ≤ 1.1 16-bit LSB, everywhere | The `mp3` decoder outputs 16-bit samples, so it confirms the reference to within 16-bit quantization (SNR 73–76 dB), **not** to the 90 dB threshold. Agreement at 90 dB rests on `mp3float` being the reference the requirement names. |


## The plain-stereo fixture (`fx_stereo_44k_cbr128_stereo.mp3`), added after `61d637b`

VISION success criterion 1 and `DecoderMatchesReference` name **stereo** beside joint stereo. Every earlier `fx_stereo_*`
fixture is joint stereo (channel mode 1) in every audio frame; their only mode-0 frame is the Info/Xing tag frame, which
carries no audio. The owner approved adding one genuine stereo fixture with independently trustworthy reference audio
(continuum-architecture prompt 080, ruling 1), as one dedicated commit on this branch.

- **Generation:** the same path as every other fixture, `python tools/make-testdata.py --fixtures .tools/ffmpeg.exe`, with
  one new case: 44.1 kHz, 2 channels, 3 s, libmp3lame `-b:a 128k -joint_stereo 0`. The source is the same seeded synthetic
  signal; left and right share a common part and differ in the rest (their difference is −5.5 dB relative to the left
  channel, and no reference sample has L = R), so a decoder that mixes or duplicates channels fails the comparison.
  Rerunning the generator reproduced the six earlier fixtures and `fx_mono_24k_cbr32.ref.s16` byte for byte.
- **Encoder:** ffmpeg 9.0.2-essentials_build-www.gyan.dev (binary SHA-256 as in `MANIFEST.json`), libmp3lame from LAME 3.100.
  Encoder string in the LAME tag: `Lavc63.1.`. Encoder delay 576, end padding 756.
- **Channel mode, read from the bytes, not trusted from the flag:** 117 frames; frame 1 is the Info tag frame; all 116 audio
  frames have channel mode 0 (stereo). `node tools/check-reference-pcm.mjs` prints the per-file mode count.
- **Fixture SHA-256:** `e5f4076155329b39c3a161d8cd2108141964d6b2391e96e008502fdbf8e7ad19` (48944 bytes).
- **Reference:** `node tools/make-reference-pcm.mjs .tools/ffmpeg.exe`, the same tool, invocation and ffmpeg binary as the
  six earlier references. Regenerating left the six earlier `.f32le` files byte-identical. Output SHA-256
  `78e816163fbc0c18250092d55473ce938098e8680166ab86073ba740bc069280` (1058400 bytes = 132300 samples × 2 channels); a second
  run gives the same bytes.
- **Corroboration:** no reference evidence predates this fixture, so `check-reference-pcm.mjs` checks its digests, channel
  count and gapless length and says it has no earlier evidence. The second decoder, ffmpeg's fixed-point `mp3`
  (`ffmpeg -v error -c:a mp3 -f mp3 -i <fixture> -f f32le -`), gives equal length and max abs difference 3.30e-5
  (1.08 16-bit LSB, SNR 75.0 dB), the same agreement as on the six earlier fixtures, with the same limit: 16-bit, so not
  to 90 dB.
- Nothing from `src/` was used to make or check the fixture or its reference.

`.tools/` (the ffmpeg binary) remains git-ignored. Regenerate with
`node tools/make-reference-pcm.mjs [ffmpeg]`, then verify with `node tools/check-reference-pcm.mjs`.
