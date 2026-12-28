#!/bin/sh
# Builds the ordinary street cars and packs them: sh scripts/blender/cars/street.sh <build-dir>
set -e
OUT="${1:-assets-src/cars/street}"
/opt/homebrew/bin/blender --background --factory-startup --disable-autoexec --python scripts/blender/cars/street.py -- "$OUT" | grep STREET
for raw in "$OUT"/*-raw.glb; do
  name=$(basename "$raw" -raw.glb)
  node scripts/blender/cars/pack.mjs "$raw" "public/models/vehicles/$name-v1.glb"
done
