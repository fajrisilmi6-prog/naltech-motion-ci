# DESIGN — Naltech Motion Skills promo poster (9:16)

**Intent:** 6-second vertical motion-graphics title card that shows what the skill produces,
rendered by CI from one HTML canvas. Audience: designers and developers scrolling short-form
feeds; they see the frame before they read a word.

**Reading this as:** a print-poster-turned-microfilm (riso ink on warm paper, trimmed with
crop marks) that lets the poster break into movement — not a SaaS dashboard or a dark tech ad.
**Dials:** ENERGY 4 / RHYTHM 3 / MOTION 3 (up from 2/2/1 in the first starter).

## Direction (decided before code)

- **Palette:** paper `#F2E9DA`, ink `#17130E`, muted ink `#5E574B`, single accent vermilion
  `#B8300C`. Four roles, one accent. Contrast: ink/paper 14.1:1, muted/paper 5.9:1,
  accent/paper 5.0:1 (normal-text AA), paper/accent 5.0:1.
- **Type:** two families, both vendored in `fonts/` (OFL, silkscreen-safe for CI):
  - *Anton* — poster display, used for the stacked headline, ticker, lockup, labels.
  - *Instrument Serif Italic* — one quiet voice for the human sentences; contrast inside
    the reading column instead of a third UI font.
  - Sizes: hook 104px, italic 62px, specs 44–46px, lockup 96/40px, labels 12–18px.
- **Motif:** the frame tape on the left edge. A ruler with one tick per second and an accent
  marker that walks 0→180 — the real frame index, the product's actual claim (every frame is
  a pure function of `t`). Repeated only here; crop marks are its companion punctuation.
- **Safe zones (9:16):** all type lives in x 44–470, y 120–752 (output px 88–940 / 240–1504,
  clear of the right 140px rail and platform captions below 1480).
- **Hard rules obeyed:** one accent; no radial glow, no gradient, no drop shadow, no glass,
  no rounded-card + border mosaic, no fake stat, no filler pill; sans is Anton (not Inter).

## Beat sheet (cut points on the 120 BPM grid, 0.5 s/beat)

| t (s) | Section | Content | Motion |
|---|---|---|---|
| 0.0–1.6 | Hook | `TULIS / KODE.` + *jadi gerak.* | Three masked lines rise with 0.06–0.10 s stagger, `easeOutExpo` settle; accent rule sweeps under the italic. |
| 1.6–3.0 | Specs | `YANG DIRENDER` + *angka dari file* + accent ticker band | Band slides in `easeOutBack`, then constant 150 px/s leftward scroll of real specs (1080×1920 · 30 FPS · H.264 · AAC 48 kHz stereo · 180 frame). |
| 3.0–4.2 | Audio | *gelombang dari bed audio yang sama.* + 27 bars | Bars read the same envelope as the ffmpeg bed (58 Hz pulse every 0.5 s + 0.75 Hz tremolo); bar *i* samples `t − i·0.045 s`, so the waveform scrolls as history. |
| 4.2–6.0 | Lockup | `NALTECH / MOTION SKILLS` + plate `animasi.naltech.web.id` + *dibuat di browser, di-render tanpa GPU.* + `@naltech.ai` | Words rise, accent square lands as full stop, ink plate wipes open left→right, micro push 1.000→1.014 over the hold. |

## Gates

- **copy claims:** every number on screen is produced by the pipeline itself (dims/fps/codec/
  frames from `verify.sh`; URL + `@naltech.ai` from upstream skill). No invented percentages.
- **type scale:** 4 sizes max per section; header 96–104, sub 40–46, body 40–44, label 12–18.
- **rhythm:** cuts front-loaded on the grid (2 / 3 / 3 / 4 beats), three different motion
  devices (mask-rise, scroller, audio-driven bars, then lockup), no element floats or loops.
- **motion:** eases named (`easeOutExpo`, `easeOutBack`), no `linear` tween, no bounce on
  more than one property, no staggered entrance on more than 4 elements.
- **assets:** both fonts vendored, no hotlinks; audio synthesized in CI, 48 kHz stereo.
