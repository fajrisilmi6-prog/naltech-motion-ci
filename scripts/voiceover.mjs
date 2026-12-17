#!/usr/bin/env node
// Voice-over + music bed for the naltech canvas reels.
//
// Why this exists: the examples ship picture only. A reel needs a spoken spine, so this
// script synthesizes one line per cut from vo/voiceover.json, then mixes it against the
// three-partial bed with the bed ducked under the voice.
//
// Provider order is ElevenLabs first, edge-tts second. The fallback is deliberate, not a
// stub: ELEVENLABS_API_KEY lives in repository secrets, and when it is absent (or the API
// answers with an error) the same script produces the same timing grid through edge-tts so
// the pipeline never has a hole where the narration should be.
//
// Hard rule: every line must fit its cut, because the picture cuts on the grid. A line that
// overruns its slot fails the build instead of talking over the next card.

import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const MANIFEST = process.env.MANIFEST ?? "vo/voiceover.json";
const AUDIO_DIR = process.env.VO_AUDIO_DIR ?? "vo/audio";
const OUT_DIR = process.env.OUT_DIR ?? "output";

const ELEVEN_KEY = (process.env.ELEVENLABS_API_KEY ?? "").trim();
const ELEVEN_VOICE = (process.env.ELEVENLABS_VOICE_ID ?? "").trim() || "pNInz6obpgDQGcFmaJgB";
const ELEVEN_MODEL = (process.env.ELEVENLABS_MODEL ?? "").trim() || "eleven_multilingual_v2";
const PROVIDER = (process.env.VO_PROVIDER ?? "auto").trim().toLowerCase();
const EDGE_RATE = process.env.EDGE_RATE ?? null;

const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));
const lines = manifest.lines ?? [];
if (lines.length === 0) throw new Error(`${MANIFEST} has no lines`);

const CUT = Number(manifest.cut_seconds);
const LEAD = Number(manifest.lead ?? 0);
const SLOT = CUT - LEAD;
const VOICE = manifest.voice ?? "id-ID-ArdiNeural";
const RATE = EDGE_RATE ?? manifest.rate ?? "+0%";
const DURATION_SEC = Number(process.env.DURATION_SEC ?? CUT * lines.length);
const FADE_OUT = Math.max(0, DURATION_SEC - 0.6).toFixed(3);

if (!(CUT > 0 && LEAD >= 0 && SLOT > 0)) throw new Error("bad cut_seconds/lead in manifest");
if (Math.abs(DURATION_SEC - CUT * lines.length) > 1e-6) {
  throw new Error(
    `DURATION_SEC ${DURATION_SEC} does not match ${lines.length} cuts x ${CUT}s = ${CUT * lines.length}s`,
  );
}
lines.forEach((line, i) => {
  if (line.cut !== i + 1) throw new Error(`line ${i} claims cut ${line.cut}, expected ${i + 1}`);
});

const useEleven = PROVIDER === "elevenlabs" || (PROVIDER === "auto" && ELEVEN_KEY.length > 0);
if (PROVIDER === "elevenlabs" && !ELEVEN_KEY) {
  throw new Error("VO_PROVIDER=elevenlabs but ELEVENLABS_API_KEY is empty");
}

const ffprobeDuration = (file) =>
  Number(
    execFileSync(
      "ffprobe",
      ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file],
      { encoding: "utf8" },
    ).trim(),
  );

const edgeAvailable = spawnSync("edge-tts", ["--version"], { encoding: "utf8" }).status === 0;
if (!useEleven && !edgeAvailable) {
  throw new Error("no voice-over provider: ELEVENLABS_API_KEY unset and edge-tts not on PATH");
}

async function synthEleven(text, file) {
  const url =
    `https://api.elevenlabs.io/v1/text-to-speech/${ELEVEN_VOICE}?output_format=mp3_44100_128`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "xi-api-key": ELEVEN_KEY, "content-type": "application/json" },
    body: JSON.stringify({
      text,
      model_id: ELEVEN_MODEL,
      voice_settings: { stability: 0.45, similarity_boost: 0.75, style: 0, use_speaker_boost: true },
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 200).replace(/\s+/g, " ");
    throw new Error(`ElevenLabs HTTP ${res.status}: ${detail}`);
  }
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length < 2048) throw new Error(`ElevenLabs returned ${bytes.length} bytes`);
  writeFileSync(file, bytes);
}

function synthEdge(text, file) {
  const run = spawnSync(
    "edge-tts",
    ["--voice", VOICE, "--rate", RATE, "--text", text, "--write-media", file],
    { encoding: "utf8" },
  );
  if (run.status !== 0) {
    throw new Error(`edge-tts exit ${run.status}: ${(run.stderr ?? "").trim().slice(0, 200)}`);
  }
}

mkdirSync(AUDIO_DIR, { recursive: true });
mkdirSync(OUT_DIR, { recursive: true });

const timings = [];
console.log(
  `voice-over: ${lines.length} lines, provider=${useEleven ? "elevenlabs" : "edge-tts"}, ` +
    `slot=${SLOT.toFixed(2)}s, duration=${DURATION_SEC}s`,
);

for (const line of lines) {
  const file = path.join(AUDIO_DIR, `line_${String(line.cut).padStart(2, "0")}.mp3`);
  const offset = (line.cut - 1) * CUT + LEAD;
  let provider = useEleven ? "elevenlabs" : "edge-tts";
  let lastError = null;

  // edge-tts intermittently answers "No audio was received" for a single line; retry before
  // declaring the line dead, and always keep the passthrough to the other provider open.
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      if (provider === "elevenlabs") await synthEleven(line.text, file);
      else synthEdge(line.text, file);
      lastError = null;
      break;
    } catch (err) {
      lastError = err;
      if (attempt === 3 && provider === "elevenlabs" && PROVIDER === "auto") {
        console.log(`::warning::ElevenLabs failed for cut ${line.cut} (${err.message}); using edge-tts`);
        provider = "edge-tts";
        attempt = 0;
        continue;
      }
      if (attempt < 3) await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
  if (lastError) throw new Error(`cut ${line.cut} synthesis failed: ${lastError.message}`);

  const dur = ffprobeDuration(file);
  if (dur > SLOT) {
    throw new Error(
      `cut ${line.cut} narration is ${dur.toFixed(2)}s, slot is ${SLOT.toFixed(2)}s — ` +
        `trim the line in ${MANIFEST} or lengthen cut_seconds`,
    );
  }
  if (dur < 0.4) throw new Error(`cut ${line.cut} narration is ${dur.toFixed(2)}s — too short to be speech`);
  timings.push({ cut: line.cut, provider, offset: Number(offset.toFixed(3)), duration: Number(dur.toFixed(3)), text: line.text });
  console.log(
    `  cut ${line.cut} [${provider}] starts ${offset.toFixed(2)}s dur ${dur.toFixed(2)}s ` +
      `(headroom ${(SLOT - dur).toFixed(2)}s)`,
  );
}

const bedInputs = ["220", "329.63", "523.25", "58"].flatMap((f) => [
  "-f", "lavfi", "-i", `sine=frequency=${f}:sample_rate=48000:duration=${DURATION_SEC}`,
]);
const voInputs = timings.flatMap((t) => [
  "-i", path.join(AUDIO_DIR, `line_${String(t.cut).padStart(2, "0")}.mp3`),
]);

const voLabels = timings.map((_, i) => `[vo${i}]`).join("");
const graph = [
  "[0:a][1:a][2:a]amix=inputs=3:weights='1 0.6 0.3':normalize=0,tremolo=f=0.75:d=0.15,volume=0.45,aformat=channel_layouts=stereo[pad]",
  "[3:a]volume='2.2*exp(-16*mod(t,0.5))':eval=frame,pan=stereo|c0=c0|c1=c0[kick]",
  "[pad][kick]amix=inputs=2:normalize=0[bed]",
];
timings.forEach((t, i) => {
  const ms = Math.round(t.offset * 1000);
  graph.push(
    `[${4 + i}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${ms}|${ms}[vo${i}]`,
  );
});
graph.push(
  `${voLabels}amix=inputs=${timings.length}:normalize=0,` +
    "loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[vomix]",
);
graph.push("[vomix]asplit=3[voSide][voDuck][voOnly]");
graph.push(`[voOnly]apad=whole_dur=${DURATION_SEC}[voPadded]`);
graph.push(
  "[bed][voSide]sidechaincompress=threshold=0.03:ratio=8:attack=15:release=350[bedDucked]",
);
graph.push(
  `[bedDucked][voDuck]amix=inputs=2:normalize=0,alimiter=limit=0.9,` +
    `afade=t=in:st=0:d=0.12,afade=t=out:st=${FADE_OUT}:d=0.6,` +
    // The voice chain can end before the bed (amix/sidechaincompress stop at the shorter
    // input), and -shortest would then cut the picture to match. Pad to the exact grid.
    `apad=whole_dur=${DURATION_SEC}[aout]`,
);

const mixFile = path.join(OUT_DIR, "audio-mix.wav");
const voFile = path.join(OUT_DIR, "vo-lines.wav");
const ff = spawnSync(
  "ffmpeg",
  [
    "-y",
    ...bedInputs,
    ...voInputs,
    "-filter_complex", graph.join(";"),
    "-map", "[aout]", "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", "-t", String(DURATION_SEC), mixFile,
    "-map", "[voPadded]", "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", "-t", String(DURATION_SEC), voFile,
  ],
  { encoding: "utf8" },
);
if (ff.status !== 0) {
  console.error(ff.stderr?.slice(-2500));
  throw new Error(`ffmpeg mix failed with exit ${ff.status}`);
}

// Fail here, not three steps later in verify.sh: -shortest in the mux silently trims the
// picture to the audio, so a short audio track shows up as a frame-count error. Tolerance is
// one frame's worth of slack — apad/aresample can land a hair short of the requested pad.
for (const file of [mixFile, voFile]) {
  const dur = ffprobeDuration(file);
  if (Math.abs(dur - DURATION_SEC) > 0.05) {
    throw new Error(`${file} is ${dur.toFixed(3)}s, expected ${DURATION_SEC}s`);
  }
}

const timingsFile = path.join(AUDIO_DIR, "timings.json");
writeFileSync(
  timingsFile,
  JSON.stringify(
    { duration: DURATION_SEC, cut_seconds: CUT, lead: LEAD, provider: useEleven ? "elevenlabs" : "edge-tts", lines: timings },
    null,
    2,
  ) + "\n",
);
console.log(`wrote ${mixFile}, ${voFile}, ${timingsFile}`);
