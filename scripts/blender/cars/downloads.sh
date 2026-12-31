#!/bin/sh
# The two downloaded cars of the street: sh scripts/blender/cars/downloads.sh <folder with bolero.glb and suv_car.glb> [build-dir]
set -e
OUT="${2:-assets-src/cars/downloads}"
BLENDER="/opt/homebrew/bin/blender --background --factory-startup --disable-autoexec --python"
$BLENDER scripts/blender/cars/downloads.py -- "$1" "$OUT" | grep CAR
$BLENDER scripts/blender/cars/street.py -- "$OUT" hill-wagon compact-suv | grep STREET
for raw in "$OUT"/*-raw.glb; do
  name=$(basename "$raw" -raw.glb)
  node scripts/blender/cars/pack.mjs "$raw" "public/models/vehicles/$name-v1.glb"
done
