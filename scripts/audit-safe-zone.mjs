// Pixel-level gate: re-render a sample of the timeline inside the same browser that
// captures it and fail if any ink lands outside the authored safe band.
//
// Text that runs off the right edge or drifts into the platform UI zone is the failure
// mode a canvas reel cannot see by itself — there is no layout engine to complain.
// Sampling every 0.5 s catches each reveal without paying for a full second render.
import { chromium } from "playwright";
import path from "node:path";

const SCALE = 2;
const W = 540;
const H = 960;
const PAGE = process.env.PAGE ?? "examples/promo-poster.html";
const DURATION_SEC = Number(process.env.DURATION_SEC ?? 6.0);
const SAMPLES = Number(process.env.AUDIT_SAMPLES ?? Math.max(8, Math.round(DURATION_SEC * 2)));
const PAPER = [242, 233, 218];
// 2x-pixel band: tape ticks start at x=36, the masthead at y=244, the frame label
// ends at y=1504, so this band is the contract every cut has to hold.
const BOUNDS = {
  xmin: Number(process.env.SAFE_XMIN ?? 30),
  xmax: Number(process.env.SAFE_XMAX ?? 1050),
  ymin: Number(process.env.SAFE_YMIN ?? 200),
  ymax: Number(process.env.SAFE_YMAX ?? 1520),
};

const browser = await chromium.launch({ args: ["--force-color-profile=srgb"] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
await page.goto("file://" + path.resolve(PAGE));
await page.evaluate(async () => {
  await Promise.all([
    document.fonts.load('40px "Anton"'),
    document.fonts.load('italic 40px "Instrument Serif"'),
  ]);
  await document.fonts.ready;
});
await page.evaluate(
  ({ w, h, scale }) => {
    const canvas = document.getElementById("stage");
    canvas.width = w * scale;
    canvas.height = h * scale;
    canvas.getContext("2d").setTransform(scale, 0, 0, scale, 0, 0);
  },
  { w: W, h: H, scale: SCALE },
);

const inkBox = async (t) =>
  page.evaluate(
    ({ time, paper }) => {
      window.renderFrame(time);
      const canvas = document.getElementById("stage");
      const g = canvas.getContext("2d");
      const { data } = g.getImageData(0, 0, canvas.width, canvas.height);
      let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1, ink = 0;
      for (let y = 0; y < canvas.height; y++) {
        const row = y * canvas.width * 4;
        for (let x = 0; x < canvas.width; x++) {
          // The four 90px corner boxes are reserved for crop marks, which are meant to
          // sit in the trim area — they are not content and must not fail the audit.
          const inCornerBox =
            (x < 90 || x > canvas.width - 90) && (y < 90 || y > canvas.height - 90);
          if (inCornerBox) continue;
          const i = row + x * 4;
          const d =
            Math.abs(data[i] - paper[0]) +
            Math.abs(data[i + 1] - paper[1]) +
            Math.abs(data[i + 2] - paper[2]);
          if (d > 40) {
            ink++;
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
      return { ink, x0, y0, x1, y1 };
    },
    { time: t, paper: PAPER },
  );

const violations = [];
const step = DURATION_SEC / Math.max(1, SAMPLES - 1);
for (let i = 0; i < SAMPLES; i++) {
  const t = Math.min(DURATION_SEC - 1 / 60, i * step);
  const box = await inkBox(t);
  if (box.ink === 0) {
    violations.push(`${t.toFixed(2)}s: canvas is blank (no ink found)`);
    continue;
  }
  if (
    box.x0 < BOUNDS.xmin ||
    box.x1 > BOUNDS.xmax ||
    box.y0 < BOUNDS.ymin ||
    box.y1 > BOUNDS.ymax
  ) {
    violations.push(
      `${t.toFixed(2)}s: ink box x[${box.x0},${box.x1}] y[${box.y0},${box.y1}] ` +
        `outside x[${BOUNDS.xmin},${BOUNDS.xmax}] y[${BOUNDS.ymin},${BOUNDS.ymax}]`,
    );
  }
  console.log(
    `${t.toFixed(2)}s  ink=${String(box.ink).padStart(7)}  ` +
      `x[${box.x0},${box.x1}]  y[${box.y0},${box.y1}]`,
  );
}

await browser.close();

if (violations.length) {
  for (const v of violations) console.log(`::error::${v}`);
  throw new Error(`safe-zone audit failed on ${violations.length}/${SAMPLES} samples`);
}
console.log(`OK: ${SAMPLES} sampled frames stay inside the authored safe band`);
