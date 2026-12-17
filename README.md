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
3-second cuts on the cut grid, one idea per cut, hero number first, sources named on screen.
Its content is dated and attributed — no figure appears that a source line does not cover.

## Pipeline

1. `scripts/render.mjs` — loads the page, waits for both vendored fonts to decode, resizes the
   canvas to 1080x1920 (2x device scale, vector text), then calls `renderFrame(i/30)` and
   reads the canvas back as PNG, once per frame. It refuses to run when the page's declared
   `RENDER_FRAMES` disagrees with `DURATION_SEC`, and it fails on 45 identical frames in a row
   (a frozen canvas).
2. `scripts/audit-safe-zone.mjs` — re-renders sampled frames in the same browser and fails if
   any ink lands outside the authored safe band, or if a cut renders blank.
3. `scripts/verify.sh` — fails the build unless the output is H.264 1080x1920 @ 30fps, the
   expected frame count, AAC 48kHz stereo, the requested duration, and non-silent audio.
4. `.github/workflows/render.yml` — runs all three on `workflow_dispatch`, uploads the MP4 plus
   a contact sheet.

Dispatch inputs: `page`, `duration_sec`, `sheet_fps`, `artifact_name`.

## Output

- `naltech-poster-9x16.mp4` — 1080x1920, 30fps, H.264 High + AAC 48kHz stereo, 6.0s
- `hotman-paris-news.mp4` — same spec, 24.0s, 720 frames
- `contact-sheet.png` — QA frames at `sheet_fps`

## Notes

- The page has no audio. The workflow synthesizes a 48kHz stereo bed: a 220/329.63/523.25 Hz
  pad with a 58 Hz pulse every 0.5 s (120 BPM). The bars in the audio section read the same
  envelope, so the picture is driven by the actual bed rather than a decorative loop.
- Fonts are vendored under `fonts/` (SIL OFL) so CI never depends on a Google Fonts fetch.
- `DESIGN.md` records the antislop pass: dials, palette with contrast ratios, safe zones,
  beat sheet, and the copy-claims gate (no invented stats).
- Layout is authored at 540x960 and rendered at 2x. Coordinates are never upscaled.