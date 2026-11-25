# Promo: "Find the chorus" (about 82 s, narrated)

Files: `promo.mp4` (H.264 + AAC, 1280x720, 24 fps, soft subtitle track), `captions.vtt`, `transcript.md`, `storyboard.md`.
Demonstrated implementation: `2e9381b` (last change to `src/`, `web/`, `server.mjs`; the app in beat 2 is that build).

## What is real and what is drawn

- Beat 2 is a screen recording of the real application (Playwright video of system Chrome), not a mock-up.
- The sound under beat 2 is what the app played: the build reads the recorded play/pause/resume/seek timeline and replays the demo track through **our own decoder** (`src/decoder`), so the pause silence and the jump to the chorus are real.
- Beats 1, 3, 4 are scripted 2D animation: SVG assets in `assets/` drawn by the keyframes in `movie/movie.js`, rendered frame by frame (`build.mjs render`).
- The narrator is a local Windows SAPI voice (Microsoft Zira Desktop, rate -1); no network service, no credentials.
- The demo track is synthetic (`make-demo-audio.py`: plucked-string chords, bass, drums; the chorus at 0:38 is brighter with a lead line) encoded with libmp3lame through ffmpeg. No third-party music.

## Rebuild

Requires Node 24, Python 3 with numpy, PowerShell (Windows SAPI), Chrome, `playwright-core` (`npm install`), and ffmpeg at `.tools/ffmpeg.exe` (or `FFMPEG=...`; used only as an encoder here).

```
node server.mjs &                         # the app on :8731
node docs/demo/build.mjs all              # audio -> capture -> render -> mix -> assemble
node docs/demo/build.mjs capture          # just re-record scene 2 (real app); then run mix and assemble
node docs/demo/build.mjs render           # just the animated scenes 1, 3, 4 (STILLS_ONLY=1 for six preview PNGs per scene)
node docs/demo/build.mjs mix && node docs/demo/build.mjs assemble
```

Everything is paced from the measured length of each narration sentence (`plan.mjs`), so changing a sentence in `narration.json` and rerunning `build.mjs all` re-times the capture, the animation, the audio and the captions.
Raw takes, frames and intermediate audio are written to `out/demo/` (gitignored). To replace one scene: edit its source and run its step, then `mix` and `assemble`.

## Review log (what was actually checked, 82.1 s cut)

Run `node docs/demo/review.mjs` (writes frames to `out/demo/review/`).

Machine checks, all passed: the MP4 fully decodes with no errors; H.264 1280x720 24 fps + AAC 48 kHz stereo + soft subtitle track; duration 82.13 s (within 60-90 s);
no clipping and audible narration in every scene (max -1.2 to -4.3 dB, mean about -22 dB); all 12 caption intervals contain speech louder than the gap before them.

Frame review by the Developer (stills pulled from the final MP4): opening desk scene, the error dialog with the character's reaction, the camera dive into the laptop screen,
the real app (open, pause with "Paused at 0:09" and a frozen time, seek click showing "Playing" at 0:43 inside the chorus), the pull-back to Marta in headphones, the tick on the sticky note with the guitar, and the title card.
The recording and the sound line up: the audio bed starts 0.3 s after the Choose click, and a frame 1.5 s after the click shows the app at 0:01 (frame 48).

Defects found and fixed during review: (1) the cross-fade filter graph hung ffmpeg, replaced by a two-step assemble; (2) a fade overlay was left opaque in scenes 3 and 4 (stills caught it);
(3) the error dialog was drawn on a blank screen, now on top of the player window; (4) the app still on the laptop was letterboxed, now cropped to the app card.

Claim review correction: beat 3 originally said "No installer, no codec pack, nothing uploaded."; "no installer" is not demonstrated (running the app needs Node and `node server.mjs`), so the line is now "Chorus found. No codec pack, and the file never leaves her computer." (supported: the page has its own decoder; the file is read locally and the upload endpoint exists only under `--test-hooks`). Only that sentence was re-synthesised; scenes 3 and 4 were re-rendered to the new timing, scene 2 (the recording) is unchanged.

**Not checked by the Developer**: nobody listened to the exported cut with sound (the narrator is a basic SAPI voice and its intelligibility over the music bed was judged only by the loudness numbers above);
caption timing was verified from the audio energy, not by watching the captions in a player; spoken claims are checked against the verified behaviour in `storyboard.md`, but the calling session has to accept the cut.
In the recording a yellow dot marks the pointer; it sits on top of the play button at the moment of the pause, so the state is also readable from the "Paused at" text.
