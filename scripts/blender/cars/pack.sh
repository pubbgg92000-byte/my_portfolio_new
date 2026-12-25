#!/bin/sh
# Packs the raw car GLBs written by build.py with pack.mjs (gltf-transform: weld, Meshopt without quantization). Nothing here merges, renames or flattens nodes.
#   sh scripts/blender/cars/pack.sh <build-dir>     (build-dir holds <id>-raw.glb and <id>-v1.json)
set -e
SRC="${1:-assets-src/cars}"
DST="public/models/vehicles"
for id in ev-coupe-suv grand-tourer saloon roadster; do
  node scripts/blender/cars/pack.mjs "$SRC/$id-raw.glb" "$DST/$id-v1.glb" >/dev/null
  for t in lod far; do
    node scripts/blender/cars/pack.mjs "$SRC/$id-$t-raw.glb" "$DST/$id-$t-v1.glb" >/dev/null
    ls -l "$DST/$id-$t-v1.glb" | awk '{print $5, $9}'
  done
  cp "$SRC/$id-v1.json" "$DST/$id-v1.json"
  ls -l "$DST/$id-v1.glb" | awk '{print $5, $9}'
done
