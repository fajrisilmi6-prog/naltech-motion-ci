#!/usr/bin/env bash
# Fail closed: the artifact only counts as a video if every one of these holds.
set -euo pipefail

FILE="${1:-output/naltech-demo-9x16.mp4}"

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
[ "$FRAMES" = "180" ]       || fail "jumlah frame harus 180 (6s @30fps), dapat '$FRAMES'"
[ "$ACODEC" = "aac" ]       || fail "codec audio harus aac, dapat '$ACODEC'"
[ "$RATE" = "48000" ]       || fail "sample rate audio harus 48000, dapat '$RATE'"
[ "$CHANS" = "2" ]          || fail "audio harus stereo, dapat ${CHANS}ch"

awk -v d="$DUR" 'BEGIN { exit (d >= 5.9 && d <= 6.2) ? 0 : 1 }' \
  || fail "durasi harus ~6.0s, dapat ${DUR}s"

echo "OK: artifact memenuhi standar skill (9:16, 30fps, H.264 + AAC 48kHz stereo, 6s)"
