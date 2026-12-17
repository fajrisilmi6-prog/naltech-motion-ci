// Deterministic frame capture for naltech-motion-skills demo.
// The demo exposes a pure renderFrame(t) and nothing else: no export, no audio.
// So we drive it headlessly, one exact t per frame, and let ffmpeg do the muxing.
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const FPS = 30;
const DURATION_SEC = 6.0;
const SCALE = 2;                 // canvas is authored at 540x960; 2x -> 1080x1920
const W = 540;
const H = 960;
const totalFrames = Math.round(FPS * DURATION_SEC);
const outDir = path.resolve("frames");

await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({
  args: [
    "--force-color-profile=srgb",
    "--font-render-hinting=none",
    "--allow-file-access-from-files",
  ],
});

const page = await browser.newPage({
  viewport: { width: W, height: H },
  deviceScaleFactor: 1,
});

await page.goto("file://" + path.resolve("examples/promo-poster.html"));
await page.evaluate(() => document.fonts.ready);

// Fonts must be decoded before frame 0, or the first frames fall back to a system face.
await page.evaluate(async () => {
  await Promise.all([
    document.fonts.load('40px "Anton"'),
    document.fonts.load('italic 40px "Instrument Serif"'),
  ]);
  await document.fonts.ready;
});
if (!(await page.evaluate(() => window.renderFrame instanceof Function))) {
  throw new Error("page does not expose renderFrame(t)");
}

// Re-size the backing store and scale the context so the authored 540x960 coordinate
// space renders at 1080x1920 with real vector text instead of an upscale.
await page.evaluate(
  ({ w, h, scale }) => {
    const canvas = document.getElementById("stage");
    canvas.width = w * scale;
    canvas.height = h * scale;
    canvas.getContext("2d").setTransform(scale, 0, 0, scale, 0, 0);
  },
  { w: W, h: H, scale: SCALE },
);

for (let i = 0; i < totalFrames; i++) {
  const t = i / FPS;
  const dataUrl = await page.evaluate((time) => {
    window.renderFrame(time);
    return document.getElementById("stage").toDataURL("image/png");
  }, t);

  const comma = dataUrl.indexOf(",");
  if (comma < 0) throw new Error(`frame ${i}: canvas produced no PNG data`);
  await writeFile(
    path.join(outDir, `frame_${String(i).padStart(4, "0")}.png`),
    Buffer.from(dataUrl.slice(comma + 1), "base64"),
  );
}

await browser.close();
console.log(`captured ${totalFrames} frames at ${FPS}fps -> ${outDir}`);
