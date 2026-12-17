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

## Pipeline

1. `scripts/render.mjs` — loads the page, waits for both vendored fonts to decode, resizes the
   canvas to 1080x1920 (2x device scale, vector text), then calls `renderFrame(i/30)` and
   reads the canvas back as PNG, 180 times.
2. `scripts/verify.sh` — fails the build unless the output is H.264 1080x1920 @ 30fps,
   180 frames, AAC 48kHz stereo, ~6.0s.
3. `.github/workflows/render.yml` — runs both on `workflow_dispatch`, uploads the MP4 plus a
   contact sheet.

## Output

- `naltech-poster-9x16.mp4` — 1080x1920, 30fps, H.264 High + AAC 48kHz stereo, 6.0s
- `contact-sheet.png` — six QA frames, one per second

## Notes

- The page has no audio. The workflow synthesizes a 48kHz stereo bed: a 220/329.63/523.25 Hz
  pad with a 58 Hz pulse every 0.5 s (120 BPM). The bars in the audio section read the same
  envelope, so the picture is driven by the actual bed rather than a decorative loop.
- Fonts are vendored under `fonts/` (SIL OFL) so CI never depends on a Google Fonts fetch.
- `DESIGN.md` records the antislop pass: dials, palette with contrast ratios, safe zones,
  beat sheet, and the copy-claims gate (no invented stats).
- Layout is authored at 540x960 and rendered at 2x. Coordinates are never upscaled.