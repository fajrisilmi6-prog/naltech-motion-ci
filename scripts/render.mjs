// Deterministic frame capture for naltech-motion-skills examples.
// Every example exposes a pure renderFrame(t) and nothing else: no export, no audio.
// So we drive it headlessly, one exact t per frame, and let ffmpeg do the muxing.
//
// PAGE           which example to capture (defaults to the poster demo)
// DURATION_SEC   must match the canvas' own TOTAL/FPS, or the last frames repeat art
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const FPS = 30;
const DURATION_SEC = Number(process.env.DURATION_SEC ?? 6.0);
const PAGE = process.env.PAGE ?? "examples/promo-poster.html";
const SCALE = 2;                 // examples are authored at 540x960; 2x -> 1080x1920
const W = 540;
const H = 960;
const totalFrames = Math.round(FPS * DURATION_SEC);
const outDir = path.resolve("frames");

if (!Number.isFinite(DURATION_SEC) || DURATION_SEC <= 0) {
  throw new Error(`DURATION_SEC must be a positive number, got ${process.env.DURATION_SEC}`);
}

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

await page.goto("file://" + path.resolve(PAGE));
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
  throw new Error(`${PAGE} does not expose renderFrame(t)`);
}

// The example declares how long it is; a mismatch means we would be capturing art
// that has already settled. Fail instead of shipping a padded render.
const declared = await page.evaluate(() => window.RENDER_FRAMES ?? null);
if (declared !== null && declared !== totalFrames) {
  throw new Error(
    `${PAGE} declares RENDER_FRAMES=${declared} but DURATION_SEC=${DURATION_SEC} asks for ${totalFrames}`,
  );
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

// A frame whose art is only text can be verified cheaply: if two adjacent frames are
// byte-identical the canvas stopped animating, which is the freeze failure mode.
let identicalRuns = 0;
let prevHash = null;

for (let i = 0; i < totalFrames; i++) {
  const t = i / FPS;
  const dataUrl = await page.evaluate((time) => {
    window.renderFrame(time);
    return document.getElementById("stage").toDataURL("image/png");
  }, t);

  const comma = dataUrl.indexOf(",");
  if (comma < 0) throw new Error(`frame ${i}: canvas produced no PNG data`);
  const bytes = Buffer.from(dataUrl.slice(comma + 1), "base64");

  const hash = bytes.length + ":" + bytes.subarray(0, 512).toString("base64");
  if (hash === prevHash) identicalRuns++;
  else identicalRuns = 0;
  prevHash = hash;

  await writeFile(
    path.join(outDir, `frame_${String(i).padStart(4, "0")}.png`),
    bytes,
  );

  // 1.5 s of frozen canvas is a stuck render, not a hold.
  if (identicalRuns >= 45) {
    throw new Error(`frame ${i}: canvas frozen for ${identicalRuns + 1} consecutive frames`);
  }
}

await browser.close();
console.log(
  `captured ${totalFrames} frames at ${FPS}fps from ${PAGE} (${DURATION_SEC}s) -> ${outDir}`,
);
