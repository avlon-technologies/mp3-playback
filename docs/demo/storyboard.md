# Promo storyboard: "Find the chorus"

Audience: a musician with a recording on a USB stick and a few minutes to find one moment in it. Recognisable problem: the old player wants a codec pack and then calls the file unsupported.
Outcome shown (from VISION.md, all of it demonstrated by the tested app): open a local MP3, hear it, pause it, resume where it left off, seek to another point.
Character: **Marta**, a guitarist with a round-glasses-and-bun silhouette, mustard sweater, teal chair. Setting: her desk at home (window, wall clock, sticky note, mug, guitar leaning on the shelf).
Style: flat 2D vector, warm room against the cool slate/teal of the app so the real UI stands out. Total length about 83 s; all durations below follow the measured narration (see `plan.mjs`).

Voice: local Windows SAPI voice (Microsoft Zira Desktop), rate -1. Captions: `captions.vtt`. Sources: `assets/*.svg` (characters, props, background), `movie/movie.js` (keyframes), `build.mjs`.

## Beat 1: the problem (0:00-0:25, animated)

| Action | Voice | Gestures that carry it with the sound off | Transition |
|---|---|---|---|
| Marta types at the laptop, sticky note "chorus @ 0:38" on the wall, USB stick on the desk. The clock ticks. | "Five minutes before rehearsal, Marta needs to find the chorus in last week's recording." | brows rise, mouth moves, hand taps keys | - |
| She slides the USB stick into the laptop; an old player window says "Installing codec pack..." with a stuck 3 % bar and a spinner. | "Her old player wants to install a codec pack first." | brows frown, she leans in, the clock hand speeds up | - |
| An "Unsupported format" dialog; the laptop shakes. | "Then it tells her the file is not supported." | eyes squint, grimace, sweat drop, both hands on her head | - |
| A light bulb pops over her head; she opens a page whose screen reads "Open an MP3 and listen". | "All she needs is to hear it, stop it, and jump to the right spot." | brows up, open mouth turns into a smile | the camera dives into the laptop screen (last 2 s); cross-fade (0.6 s) into the real app recording |

## Beat 2: the real app solving it (0:24-0:58, screen recording of the tested build)

Recorded with Playwright video on the tested revision, 1280x720, dark theme, deterministic synthetic demo track (`make-demo-audio.py`, a 100 s "rehearsal" whose chorus starts at 0:38). A yellow dot shows the pointer. Each action is paced to the narration.

| Action in the app | Voice |
|---|---|
| The empty state; the pointer goes to "Choose an MP3 file" and clicks; the file loads and the waveform fills in. | "So she opens mp3-playback, and chooses the file." |
| The track plays, playhead and time advance. | "It starts playing at once, decoded by the page's own code." |
| She clicks pause; the play icon returns, the status says "Paused at ...", the time stays put. | "She pauses. The sound stops, and the time holds." |
| She clicks play; the time continues from the same value. | "She presses play, and it carries on from the same moment." |
| She clicks the waveform near 38 s; the playhead jumps and the chorus plays. | "Now she clicks the waveform to jump to the chorus. The time and the sound agree." |

The sound under beat 2 is not a stock bed: the build replays exactly what the app played (play, pause, resume, seek events from the recording), decoded by our own decoder, so the silence during the pause is real.

## Beat 3: what changed (0:58-1:12, animated)

| Action | Voice | Gestures | Transition |
|---|---|---|---|
| Camera pulls back from the laptop (showing a still of the app) to Marta in headphones, nodding to the chorus, music notes floating from the screen. | "Chorus found. No codec pack, and the file never leaves her computer." | happy eyes, smile, head bob on the beat, raised hand | cross-fade in from the app |
| She reaches to the sticky note and ticks it; sparkles; the headphones come off, the guitar slides into her lap, she plays. | "Marta ticks it off, and picks up her guitar." | check mark draws, mouth opens (singing) | fade to the title colour |

## Beat 4: the name (1:12-1:23, title card)

| Action | Voice |
|---|---|
| Seven bars rise, "mp3-playback" fades up, then the line, then "Its MP3 decoder is written from scratch." | "mp3-playback. Open an MP3. Hear it. Pause, resume, jump." |

Supported claims: no codec pack (the page carries its own decoder; "no installer" is NOT claimed, because running it needs Node and `node server.mjs`), the file never leaves her computer (the file is read with File.arrayBuffer and decoded in a worker; the server only serves static files, and its upload endpoint exists only under `--test-hooks`), "decoded by the page's own code" and "written from scratch" (`src/decoder`, no platform decoder), pause holds the position and resume continues from it, seek lands where displayed (`docs/VERIFICATION.md`, journey checks).
