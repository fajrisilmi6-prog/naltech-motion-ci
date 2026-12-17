---
name: naltech-motion-skills
description: Open-source Agent Skill for building cinematic motion graphics, 9:16 lip-sync cartoon podcast shorts, and 3D editorial explainer videos in code (Remotion, HTML Canvas, GSAP, Three.js, and local WebCodecs MP4 + AAC 48kHz audio export). Trigger whenever creating programmatic promo videos, animated podcast clips, kinetic typography reels, or browser-rendered MP4 video tools.
metadata:
  author: zainalsalamun
  version: "1.0.0"
  homepage: "https://animasi.naltech.web.id"
---

# Naltech Motion Skills — Agent Skill

Build real, broadcast-grade programmatic videos in code without After Effects and without cloud GPU render queues. This skill follows the modular router pattern: load only the specific rule file(s) needed for your active video format.

## When to Use This Skill

Use this skill when the user asks to:
- Build a **9:16 vertical cartoon podcast clip** with expressive characters, audio lip-sync, cutaway props, and word-highlighted captions.
- Build a **kinetic typography / product promo motion graphic** (`9:16`, `16:9`, or `1:1`) that moves like edited cinema rather than a PowerPoint slide deck.
- Build a **3D editorial explainer video** (perspective monoliths, timeline pillars, side-by-side comparisons, lower-thirds) using Canvas 2D perspective or Three.js / Remotion.
- Export deterministic **`.MP4` (H.264 + AAC 48kHz stereo)** directly in the browser via WebCodecs + `mp4-muxer`, or via FFmpeg / Remotion CLI.

## Modular Rule Router (Load On Demand)

Read only the rule files relevant to the current task:

| Task / Format | Rule File to Load |
|---|---|
| Kinetic motion graphics, spring physics, beat-sync, avoiding slide-deck slop | [rules/motion-choreography.md](rules/motion-choreography.md) |
| 9:16 Cartoon Podcast shorts, safe-zones, character rigs, comic cutaway props | [rules/cartoon-podcast-9x16.md](rules/cartoon-podcast-9x16.md) |
| 3D Editorial Explainer stages (Monolith, Timeline, Comparison, lower-third) | [rules/explainer-3d-editorial.md](rules/explainer-3d-editorial.md) |
| Audio synthesis, 48kHz stereo mixing, RMS lip-sync envelopes, `.WAV` & `.SRT` | [rules/audio-aac-lipsync.md](rules/audio-aac-lipsync.md) |
| Zero-server browser MP4 rendering (`WebCodecs` + `mp4-muxer` + WebM fallback) | [rules/browser-webcodecs-mp4.md](rules/browser-webcodecs-mp4.md) |
| Frame-by-frame visual QA, typography contrast, and export verification | [rules/visual-qa-checklist.md](rules/visual-qa-checklist.md) |

## Non-Negotiable Core Standards

1. **Deterministic Time Driving (`renderFrame(t)`)**: Every visual element must be a pure function of timestamp `t` (seconds) or frame index `f` at `30fps`. Never depend on `Date.now()` or CSS animations during export.
2. **Real Audio Always Included**: Silent exports feel broken. Mix voiceover (user MP3/WAV or TTS) with subtle royalty-free synthesized BGM and beat-aligned SFX at `48kHz` stereo before muxing.
3. **Platform Safe-Zones**: For `9:16` (`1080x1920`), keep headlines below `y = 220px`, captions above `y = 1480px`, and clear the right `140px` TikTok/Reels action rail.
4. **Clean Editorial Palette (Zero AI Slop)**: Pick one disciplined dark or light base, one high-contrast accent, and zero muddled multi-stop neon gradients.
5. **Verify Rendered Frames**: Always inspect rendered keyframe stills and verify audio stream presence before declaring a video done.
