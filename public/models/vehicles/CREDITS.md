# Vehicle models

Derived files (originals in `assets-src/models` and `public/models/world` are untouched). Both were
split in headless Blender (`blender --background`): each wheel became its own node with its origin at
the hub so it can spin and steer, interiors and ground-shadow planes were dropped from the retro car,
parts were merged by material, then compressed with `gltf-transform optimize` (meshopt, WebP textures,
1024 px). No texture was repainted; the only badges and text in the atlases ("RETRO", "CICADA", plates)
are the artist's own fictional marks, not real brands.

| File | Title | Author | License | Source |
|---|---|---|---|---|
| sports-car-v1.glb | Cartoon Sports Car (wheels split) | RCC Design | CC-BY-4.0 | https://sketchfab.com/3d-models/cartoon-sports-car-0fd87559642a41b7a7924876ad3e9399 |
| retro-car-v1.glb | Cicada - Retro Cartoon Car (wheels split, no interior) | RCC Design | CC-BY-4.0 | https://sketchfab.com/3d-models/cicada-retro-cartoon-car-135b16b4f77249d8ad13185270f94251 |

Licence: https://creativecommons.org/licenses/by/4.0/
