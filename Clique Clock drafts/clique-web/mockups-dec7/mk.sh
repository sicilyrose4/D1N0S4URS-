#!/bin/bash
# mk.sh name... : frames in vid/<name>/ -> vid/<name>.mp4
cd "$(dirname "$0")/vid"
for k in "$@"; do
  ffmpeg -loglevel error -y -f concat -safe 0 -i "$k/list.txt" -vf "fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p" -c:v libx264 -crf 20 -movflags +faststart "$k.mp4"
  echo "$k $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$k.mp4")"
done
