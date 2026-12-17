# naltech-motion-ci

CI harness for [zainalsalamun/naltech-motion-skills](https://github.com/zainalsalamun/naltech-motion-skills).

The upstream repo is documentation plus a 145-line Canvas 2D demo. It has no `package.json`,
no export path, and no audio, so nothing there can render by itself. This repo supplies the
missing pipeline: headless Chromium drives a page's deterministic `renderFrame(t)`, one exact
timestamp per frame, and ffmpeg muxes the result.

The page rendered here is `examples/promo-poster.html`, a poster-style rewrite of the starter
(warm paper, Anton + Instrument Serif, frame tape motif). Its direction, dials and beat sheet
live in [`DESIGN.md`](DESIGN.md); the upstream starter is kept untouched at
`examples/demo-motion-starter.html`.

`examples/hotman-paris-news.html` is the same visual system driven as a news reel: eight
4-second cuts on the cut grid, one idea per cut, hero number first, sources named on screen.
Its content is dated and attributed — no figure appears that a source line does not cover.
It carries no self-credit line: the only mark on the last card is the handle.

## Voice over

`vo/voiceover.json` is the narration script: one line per cut, plus the voice, rate, cut
length and lead-in. `scripts/voiceover.mjs` synthesizes each line at its cut offset and mixes
it against the bed with the bed ducked under the voice (`sidechaincompress`).

Provider order is ElevenLabs first, edge-tts second:

- `ELEVENLABS_API_KEY` (repository secret) set → every line goes to ElevenLabs
  (`eleven_multilingual_v2`, voice from the `ELEVENLABS_VOICE_ID` variable, default
  `pNInz6obpgDQGcFmaJgB`).
- Secret unset, or the API answers with an error → the same line is produced by
  `edge-tts --voice id-ID-ArdiNeural` at the manifest rate. `VO_PROVIDER=elevenlabs|edge|auto`
  forces a path; `auto` is the default and never leaves the narration slot empty.

Each line must fit its cut (`cut_seconds - lead`). A line that overruns fails the build with
the measured duration instead of talking over the next card. `vo/audio/timings.json` records
per-line provider, offset and duration, and ships with the artifact.

## Pipeline

1. `scripts/render.mjs` — loads the page, waits for both vendored fonts to decode, resizes the
   canvas to 1080x1920 (2x device scale, vector text), then calls `renderFrame(i/30)` and
   reads the canvas back as PNG, once per frame. It refuses to run when the page's declared
   `RENDER_FRAMES` disagrees with `DURATION_SEC`, and it fails on 45 identical frames in a row
   (a frozen canvas).
2. `scripts/audit-safe-zone.mjs` — re-renders sampled frames in the same browser and fails if
   any ink lands outside the authored safe band, or if a cut renders blank. The 90px corner
   boxes are excluded because crop marks live in the trim area by design.
3. `scripts/voiceover.mjs` — narration + ducked bed (above).
4. `scripts/audit-voiceover.mjs` — measures every cut window twice: in the isolated voice track
   (speech really exists there) and in the delivered MP4. If the mux dropped the voice, the bed
   alone cannot match the isolated track's peak, so the comparison is self-calibrating rather
   than an absolute threshold.
5. `scripts/verify.sh` — fails the build unless the output is H.264 1080x1920 @ 30fps, the
   expected frame count, AAC 48kHz stereo, the requested duration, and non-silent audio.
6. `.github/workflows/render.yml` — runs all of them on `workflow_dispatch`, uploads the MP4,
   a contact sheet, and the narration timings.

Dispatch inputs: `page`, `duration_sec`, `sheet_fps`, `artifact_name`.

## Output

- `naltech-poster-9x16.mp4` — 1080x1920, 30fps, H.264 High + AAC 48kHz stereo, 6.0s
- `hotman-paris-news.mp4` — same spec, 32.0s, 960 frames, 8 narrated cuts
- `contact-sheet.png` — QA frames at `sheet_fps`, tiled to the sampled frame count
- `timings.json` — per-cut voice-over provider, offset and duration

## Notes

- The page has no audio. The bed under the narration is a 48kHz stereo 220/329.63/523.25 Hz
  pad with a 58 Hz pulse every 0.5 s (120 BPM), mixed at 0.45 so the voice sits on top and
  ducked further while a line is speaking.
- Fonts are vendored under `fonts/` (SIL OFL) so CI never depends on a Google Fonts fetch.
- `DESIGN.md` records the antislop pass: dials, palette with contrast ratios, safe zones,
  beat sheet, and the copy-claims gate (no invented stats).
- Layout is authored at 540x960 and rendered at 2x. Coordinates are never upscaled.
- Credentials never enter the repo: the ElevenLabs key is a repository secret, and the
  fallback means a missing secret degrades the voice, not the build.