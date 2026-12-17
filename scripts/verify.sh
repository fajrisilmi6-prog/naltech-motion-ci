#!/usr/bin/env bash
# Fail closed: the artifact only counts as a video if every one of these holds.
# EXPECTED_FRAMES / DUR_MIN / DUR_MAX are set by the workflow from the requested
# duration, so the gate checks the render that was actually asked for.
set -euo pipefail

FILE="${1:-output/naltech-demo-9x16.mp4}"
EXPECTED_FRAMES="${EXPECTED_FRAMES:-180}"
DUR_MIN="${DUR_MIN:-5.9}"
DUR_MAX="${DUR_MAX:-6.2}"

probe() { ffprobe -v error -select_streams "$1" -show_entries "stream=$2" -of csv=p=0 "$FILE"; }

[ -s "$FILE" ] || { echo "::error::output file missing or empty: $FILE"; exit 1; }

VCODEC=$(probe v:0 codec_name)
WIDTH=$(probe v:0 width)
HEIGHT=$(probe v:0 height)
FPS=$(probe v:0 r_frame_rate)
FRAMES=$(ffprobe -v error -select_streams v:0 -count_frames -show_entries stream=nb_read_frames -of csv=p=0 "$FILE")
ACODEC=$(probe a:0 codec_name)
RATE=$(probe a:0 sample_rate)
CHANS=$(probe a:0 channels)
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$FILE")

echo "video: $VCODEC ${WIDTH}x${HEIGHT} @ ${FPS}, frames=${FRAMES}"
echo "audio: $ACODEC ${RATE}Hz ${CHANS}ch"
echo "duration: ${DUR}s"

fail() { echo "::error::$1"; exit 1; }

[ "$VCODEC" = "h264" ]      || fail "codec video harus h264, dapat '$VCODEC'"
[ "$WIDTH" = "1080" ]       || fail "lebar harus 1080, dapat '$WIDTH'"
[ "$HEIGHT" = "1920" ]      || fail "tinggi harus 1920, dapat '$HEIGHT'"
[ "$FPS" = "30/1" ]         || fail "fps harus 30/1, dapat '$FPS'"
[ "$FRAMES" = "$EXPECTED_FRAMES" ] || fail "jumlah frame harus $EXPECTED_FRAMES, dapat '$FRAMES'"
[ "$ACODEC" = "aac" ]       || fail "codec audio harus aac, dapat '$ACODEC'"
[ "$RATE" = "48000" ]       || fail "sample rate audio harus 48000, dapat '$RATE'"
[ "$CHANS" = "2" ]          || fail "audio harus stereo, dapat ${CHANS}ch"

awk -v d="$DUR" -v lo="$DUR_MIN" -v hi="$DUR_MAX" 'BEGIN { exit (d >= lo && d <= hi) ? 0 : 1 }' \
  || fail "durasi harus ${DUR_MIN}-${DUR_MAX}s, dapat ${DUR}s"

# Skill rule: audio is mandatory, and it must not be silence.
MEAN=$(ffmpeg -hide_banner -i "$FILE" -af volumedetect -f null - 2>&1 \
        | sed -n 's/.*mean_volume: \(-\?[0-9.]*\) dB.*/\1/p')
[ -n "$MEAN" ] || fail "tidak bisa membaca mean_volume dari audio"
awk -v m="$MEAN" 'BEGIN { exit (m > -40) ? 0 : 1 }' \
  || fail "audio terlalu senyap (mean ${MEAN} dB) — skill mewajibkan bed audio 48kHz stereo"

echo "OK: artifact memenuhi standar skill (9:16, 30fps, H.264 + AAC 48kHz stereo, ${FRAMES} frame, audio mean ${MEAN} dB)"
