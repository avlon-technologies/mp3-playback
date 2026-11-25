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
| `node tools/check-reference-pcm.mjs`: against reference evidence committed **before** this commit, at `c80076d` | Per fixture: identical sample count; `head` identical (1024 samples per channel, rounded half up as that tool did); `blockRms` within 5e-9 relative; `fx_mono_24k_cbr32` equal to the earlier `.ref.s16` sample for sample (rounded half to even and clipped, as ffmpeg's `pcm_s16le` does) | Agreement with the earlier evidence across every sample it covers. It runs without ffmpeg and without `src/`. |
| A second decoder: ffmpeg's fixed-point `mp3` against this reference | Equal length on all 6 fixtures. Max abs difference 3.27e-5 to 3.35e-5, that is ≤ 1.1 16-bit LSB, everywhere | The `mp3` decoder outputs 16-bit samples, so it confirms the reference to within 16-bit quantization (SNR 73–76 dB), **not** to the 90 dB threshold. Agreement at 90 dB rests on `mp3float` being the reference the requirement names. |

`.tools/` (the ffmpeg binary) remains git-ignored. Regenerate with
`node tools/make-reference-pcm.mjs [ffmpeg]`, then verify with `node tools/check-reference-pcm.mjs`.
