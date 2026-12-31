# Vehicle models

The first two cars were rebuilt in headless Blender: each wheel is its own node with its origin at the hub, so it can spin and
steer, and parts are merged by material. Then compressed with `gltf-transform optimize` (meshopt, WebP textures).

| File | Title | Author | License | Source |
|---|---|---|---|---|
| concept-car-v1.glb | Car Concept (changed) | Eric Chadwick, Darmstadt Graphics Group GmbH; based on a CC0 model by Unity Fan | CC-BY-4.0 | https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept |
| concept-car-lod-v1.glb | Car Concept (changed, fewer triangles for phones) | Eric Chadwick, Darmstadt Graphics Group GmbH; based on a CC0 model by Unity Fan | CC-BY-4.0 | https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept |
| retro-car-v1.glb | Cicada - Retro Cartoon Car (wheels split, no interior) | RCC Design | CC-BY-4.0 | https://sketchfab.com/3d-models/cicada-retro-cartoon-car-135b16b4f77249d8ad13185270f94251 |
| parked/old-cars-v1.glb | low-poly Cars (changed) | MaX3Dd | CC-BY-4.0 | https://sketchfab.com/3d-models/low-poly-cars-a6052152abde4da1bb103f09eb1b8b7c |
| parked/neon-coupe-v1.glb, parked/neon-coupe-lite-v1.glb | Cyberpunk car (changed) | 4d_Bob | CC-BY-4.0 | https://sketchfab.com/3d-models/cyberpunk-car-b4301ff99d214d16a7a43708a5866bf0 |
| hill-wagon-near-v1.glb, hill-wagon-lod-v1.glb | Bolero (changed) | Waseem Kadri | CC-BY-4.0 | https://sketchfab.com/3d-models/bolero-9f1e594c45e24012b50992bbfeeecda0 |
| compact-suv-near-v1.glb, compact-suv-lod-v1.glb | Suv Car (changed) | Futurealiti | CC-BY-4.0 | https://sketchfab.com/3d-models/suv-car-a8cb5f05f13341af8b1cfc0958f88260 |

Licence: https://creativecommons.org/licenses/by/4.0/

- **Concept car.** The Khronos logos, licence plate and textures were removed, because the licence does not cover the
  logos. Hidden parts were dropped, triangles reduced from 213,000 to 29,000, the width narrowed by 8% and the paint
  recoloured. The script is [concept-car.py](../../../scripts/blender/concept-car.py).
- **Retro car.** "RETRO", "CICADA" and the plates are the artist's own fictional marks. Interior and shadow plane dropped.
- **Old cars.** Four parked cars. Each was painted in a colour of its own, the number plates and a sticker were blanked, and the
  sizes set to metres. **Neon coupé.** Triangles reduced from 11,400 to 8,000 (3,200 for phones) and textures from 4096 to 1024 px.
  The script for both is [old-cars.mjs](../../../scripts/old-cars.mjs).
- **Hill wagon and compact SUV.** The badge, number plates, textures and lettering were removed, together with the interior and
  the parts nobody sees. The materials are those of the other street cars, and each car has a colour of its own. Triangles went
  from 35,000 and 1,250,000 to about 11,000 (2,500 and 4,700 from further away). The script is
  [downloads.py](../../../scripts/blender/cars/downloads.py). The `far` files are original work, built to the same measures by
  [street.py](../../../scripts/blender/cars/street.py).
