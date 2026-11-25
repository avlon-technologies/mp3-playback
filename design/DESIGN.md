# Design notes

Screens: `design/screens/` (desktop 1100x760 and mobile 390x844 at 2x, light and dark themes; empty, playing, paused with keyboard focus, error).
Editable production source: `web/index.html`, `web/app.css` (tokens at the top), `web/app.js` (`drawScrubber`).
Reproduce the screens: `node server.mjs --test-hooks` then `node tools/e2e/design-shots.mjs` (Playwright + system Chrome; needs `testdata/real/` from `node tools/fetch-testdata.mjs` and `testdata/bad/` from `node tools/make-badfiles.mjs`).

## Method

The first running UI (commit "first working slice") was the baseline. A focused pass followed, using Anthropic's `frontend-design` skill read from
`anthropics/claude-plugins-official` at revision `6985b2d88dc08b4a0d202f5f0301f02e360b9cb1`
(`plugins/frontend-design/skills/frontend-design/SKILL.md`; the skill was not installed locally, so it was read at that pinned revision).

Critique of the baseline against that guidance: it landed on three of the listed defaults at once: a warm cream page, an amber accent, and identical pill chips; the
decorative live spectrum bars said nothing about the file. Changes:

| Baseline | Now | Why |
|---|---|---|
| cream + amber | deep slate (dark) / cool paper (light); teal = played, amber = "now" | a direction chosen for an instrument, not the cream/clay default |
| format pills | a four-item definition list (format, sample rate, channels, bitrate) | structure that says what the values are |
| spectrum bars + separate slider | one waveform scrubber: loudness overview drawn from our own decoder, playhead = samples handed to the output | the single expressive element; seeking is by looking at the track |
| tagline, footer marketing line | one plain line of keyboard help | cut decoration |
| error banner below the player | error banner at the top of the card | on mobile it was below the fold |

## Direction

- **Subject**: a person with a local MP3 who wants play, pause, resume, seek. Nothing else competes with that.
- **Memorable element (one)**: the scrubber. It fills in left to right as the background decode finishes, the played part is teal, the playhead is amber, and the mono line under it states the MP3 frame being played
  ("frame 1,464 of 3,284"), a fact only a decoder that owns the bitstream can state.
- **Palette** (dark / light): ground `#101c26` / `#e7eef2`; surface `#172733` / `#ffffff`; text `#e8f0f4` / `#13232d`; played `#5fd6bd` / `#0b7f6f`; now `#f3b55b` / `#b25a00`; danger `#ff9d8f` / `#a3261a`.
- **Type**: system UI stack (Segoe UI Variable / system-ui) for everything, tabular numerals for times; one monospace line for the frame readout. No web fonts, so nothing is fetched.
- **Layout**: one left-aligned column, max 760 px. Title, format list, scrubber, times, transport, status. Mobile keeps the same order; the frame readout is dropped under 420 px.
- **Motion**: none that is not caused by the user or by playback (the scrubber playhead). No entrance animations.

## Checks done on the pass (real task: open, play, seek, pause, error)

- Desktop and mobile widths, light and dark: screenshots above; no horizontal scroll at 390 px (scrollWidth 390).
- Keyboard: Tab order with a track loaded is seek bar, back, play, forward, Open another file (measured); visible 3 px focus ring (`3-paused-focus` shots); Space toggles, arrows seek 5 s, Home to start.
- Legibility: all text >= 4.5:1 against its surface in both themes (muted text `#4f6573` on white 6.1:1; `#9bb1be` on `#172733` 6.9:1; white on the light teal button 4.9:1).
- Recovery: errors are `role="alert"`, name the file and say whether the current track continues; "Choose another file" is in the banner.
- Not done: no screen-reader pass beyond the ARIA labels (`aria-valuetext` on the seek bar, live status line); no 200% zoom check; no touch-drag test on a real phone (mobile viewport was emulated in Chrome).
