# naltech-motion-ci

CI harness for [zainalsalamun/naltech-motion-skills](https://github.com/zainalsalamun/naltech-motion-skills).

The upstream repo is documentation plus a 145-line Canvas 2D demo. It has no `package.json`,
no export path, and no audio, so nothing there can render by itself. This repo supplies the
missing pipeline: headless Chromium drives the demo's own deterministic `renderFrame(t)`,
one exact timestamp per frame, and ffmpeg muxes the result.

## Pipeline

1. `scripts/render.mjs` — stops the page's rAF loop, resizes the canvas to 1080x1920, then
   calls `renderFrame(i/30)` and reads the canvas back as PNG, 180 times.
2. `scripts/verify.sh` — fails the build unless the output is H.264 1080x1920 @ 30fps,
   180 frames, AAC 48kHz stereo, ~6.0s.
3. `.github/workflows/render.yml` — runs both on `workflow_dispatch`, uploads the MP4 plus a
   contact sheet.

## Output

- `naltech-demo-9x16.mp4` — 1080x1920, 30fps, H.264 High + AAC 48kHz stereo, 6.0s
- `contact-sheet.png` — six QA frames, one per second

## Notes

- The demo has no audio. The workflow synthesizes a soft two-note 48kHz stereo bed so the
  output carries a real, in-spec audio stream instead of a silent track.
- Layout is authored at 540x960 and rendered at 2x. Coordinates are never upscaled.
