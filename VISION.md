# mp3-playback — Vision

## Accepted outcome (human-authored, verbatim)

> I can open a local MP3 file, hear it play, pause it, resume where I left off, and seek to another point in the track.

## User

A person on their own computer who has MP3 files on local disk and wants to listen to one, with ordinary transport control: play, pause, resume and seek.

## Hard constraints (from the human)

1. **The playback engine and the MP3 decoder are built from scratch.** The shipped playback path decodes the MP3 bitstream itself (frame sync, header parsing, side information, Huffman decoding, requantization, stereo processing, IMDCT and synthesis filterbank, or equivalent work for any other layer it supports).
2. Platform APIs or libraries **may** be used for file access, UI and PCM audio output only. A system codec, a browser `decodeAudioData`/`<audio>` element, a media framework or a third-party decoder **must not** be used on the shipped playback path.
3. An existing decoder (for example ffmpeg, minimp3, libmpg123) **may** be used as a test reference only.
4. Language, platform, UX and internal architecture are the Developer's choice.

## Primary journey

1. The user opens a local MP3 file through a discoverable control.
2. Playback starts (or begins on Play) and the user hears the track through the computer's audio output.
3. The user pauses; sound stops promptly and the position holds.
4. The user resumes; playback continues from the held position, not from the start and not skipping ahead.
5. The user seeks to another point (for example by a seek bar); playback continues from the new point, and the displayed position and the heard audio agree.

## Consequential exception and recovery cases

- **A file that is not a playable MP3** (wrong format, truncated, corrupt frames, or an MPEG variant the decoder does not support): the user sees a clear message, the app does not crash or play noise, and they can open another file. Corrupt frames inside an otherwise valid file are skipped or concealed instead of ending playback.
- **Seek while paused, seek near the end, seek to the start**: the position is honoured and the state (paused or playing) is preserved as the user would expect.
- **Reaching the end of the track**: playback stops cleanly and the user can play again or seek back.
- **Opening a second file during playback**: the second becomes the current track and the first stops. Audio from the two files must not mix. *(Clarified 2026-11-25 by the calling session under delegated authority, rev 3.)* The first track may keep playing while the second file is being opened, and stops at the moment the second has opened successfully. If the second file turns out to be bad, the first keeps playing undisturbed, which is the same rule as the bad-file recovery case above.

## Scope

- MPEG-1 Layer III (the common `.mp3`), mono and stereo (including joint/MS and intensity stereo), CBR and VBR, the common sample rates (32/44.1/48 kHz). MPEG-2/2.5 Layer III (16/22.05/24 kHz and 8/11.025/12 kHz) is desirable; if it is unsupported, the decoder reports that clearly.
- ID3v2 tags at the start and ID3v1 at the end are tolerated (skipped). Displaying the title is optional.
- Accurate seeking in CBR files. Seeking in VBR files uses the Xing/Info TOC where present, or otherwise an approach the Developer documents. Its accuracy is reported.

- **Equalizer** *(added 2026-11-28 at the human's request; it was an exclusion before)*: a ten-band graphic equalizer with named presets (Flat, Soft Rock, Rock, Classical and others) and per-band adjustment. It is applied to the decoded PCM by the app's own filters, in keeping with hard constraint 2, and with every band at 0 dB the output is unchanged.

## Exclusions

- Playlists, library management, streaming or network URLs, editing, effects other than the equalizer, and encoding.
- Gapless metadata (LAME encoder delay/padding trimming) is optional. If it is not implemented, account for it in the verification and report it.
- Mobile platforms, unless the chosen platform naturally covers them.

## Success criteria

1. **Decoder correctness**: for a set of real MP3 files covering mono, stereo, joint stereo, CBR, VBR and at least two sample rates, the decoded PCM is compared against a trusted reference decoder after accounting for decoder delay, alignment and rounding. The required deliverable is the **measured differences per file** (for example max abs difference, RMS error and SNR), **the files tested**, and **the formats supported**, together with a stated, justified acceptance threshold for "matches". *(Revised 2026-11-25 by the human.)* The ISO 11172-4 "full accuracy" criterion (RMS error < 2^-15 / √12 relative to full scale, max abs error ≤ 2^-14) is a **stretch goal**: report whether each file meets it, but missing it does not fail the build if the stated threshold is met and the gap is explained.
2. **Audible playback**: audio is actually delivered to the platform's PCM output, verified by observable evidence (for example captured output, loopback, or device/stream state), not only by unit tests.
3. **Transport**: pause, resume and seek are exercised during real playback through the actual controls. The position after resume continues from the pause point within a stated tolerance. After a seek, the audio corresponds to the target time within a stated tolerance.
4. **Recovery**: the non-MP3 and corrupt-file cases behave as described above.
5. **Report**: which files and formats passed, how audio output was verified, and known limitations.
