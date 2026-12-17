#!/usr/bin/env node
// Voice-over audit. Two claims are checked, both from real ffmpeg measurements:
//
//   1. Every cut window in the isolated voice track carries speech (a silently failed
//      synthesis is invisible in a mixed file, so it is measured before the mix).
//   2. The speech is still present in the delivered MP4. Instead of trusting a threshold,
//      each window's peak in the MP4 is compared against the same window's peak in the
//      isolated voice track — if the mux dropped the voice, the bed alone cannot match it.
//
// Usage: node scripts/audit-voiceover.mjs <final.mp4>

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const finalFile = process.argv[2];
if (!finalFile) throw new Error("usage: audit-voiceover.mjs <final.mp4>");

const TIMINGS = process.env.VO_TIMINGS ?? "vo/audio/timings.json";
const VO_TRACK = process.env.VO_TRACK ?? "output/vo-lines.wav";
const MAX_DROP_DB = Number(process.env.VO_MAX_DROP_DB ?? 6);
const MIN_SPEECH_DB = Number(process.env.VO_MIN_SPEECH_DB ?? -30);
const WINDOW_PAD = Number(process.env.VO_WINDOW_PAD ?? 0.25);

const plan = JSON.parse(readFileSync(TIMINGS, "utf8"));
const total = Number(plan.duration);

function peakDb(file, start, dur) {
  const r = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-v", "info", "-ss", start.toFixed(3), "-t", dur.toFixed(3), "-i", file,
     "-af", "volumedetect", "-f", "null", "-"],
    { encoding: "utf8" },
  );
  const out = `${r.stdout ?? ""}\n${r.stderr ?? ""}`;
  if (r.status !== 0) throw new Error(`ffmpeg failed reading ${file} @${start}s: exit ${r.status}`);
  const m = /max_volume: (-?[\d.]+) dB/.exec(out);
  if (!m) throw new Error(`volumedetect gave no max_volume for ${file} @${start}s`);
  return Number(m[1]);
}

const failures = [];
console.log(`voice-over audit: ${plan.lines.length} lines, provider=${plan.provider}`);
for (const line of plan.lines) {
  const start = Number(line.offset);
  const dur = Math.min(Number(line.duration) + WINDOW_PAD, total - start);
  if (dur <= 0.2) {
    failures.push(`cut ${line.cut}: window starts at ${start}s, past the end of the track`);
    continue;
  }
  const voPeak = peakDb(VO_TRACK, start, dur);
  const finalPeak = peakDb(finalFile, start, dur);
  const drop = voPeak - finalPeak;
  const ok = voPeak > MIN_SPEECH_DB && drop <= MAX_DROP_DB;
  if (!ok) {
    failures.push(
      `cut ${line.cut}: vo=${voPeak.toFixed(1)} dB final=${finalPeak.toFixed(1)} dB drop=${drop.toFixed(1)} dB`,
    );
  }
  console.log(
    `  ${ok ? "OK " : "BAD"} cut ${line.cut} @${start.toFixed(2)}s (${dur.toFixed(2)}s): ` +
      `vo ${voPeak.toFixed(1)} dB, final ${finalPeak.toFixed(1)} dB, drop ${drop.toFixed(1)} dB`,
  );
}

if (failures.length) {
  for (const f of failures) console.error(`::error::voice-over ${f}`);
  process.exit(1);
}
console.log("voice-over audit passed");
