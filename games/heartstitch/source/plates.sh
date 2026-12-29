#!/bin/sh
# Makes the far paintings of Heartstitch: sh games/heartstitch/source/plates.sh FOLDER. FOLDER has eye.jpg and the others (docs/showcase/plates).
# The lower part of each is flat mist, so only the upper part goes into the game. It needs ffmpeg and cwebp.
set -eu
for name in eye ribs wells heart spine lung; do
  [ -f "$1/$name.jpg" ] || { echo "no $name.jpg"; continue; }
  keep=864; [ $name != heart ] || keep=740
  ffmpeg -y -loglevel error -i "$1/$name.jpg" -vf "crop=1536:$keep:0:0,scale=1280:720:flags=lanczos" "${TMPDIR:-/tmp}/plate.png"
  cwebp -quiet -q 80 "${TMPDIR:-/tmp}/plate.png" -o "games/heartstitch/assets/far-$name.webp"
done
