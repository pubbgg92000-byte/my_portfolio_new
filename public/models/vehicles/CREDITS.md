# Vehicle models

Both cars were rebuilt in headless Blender: each wheel is its own node with its origin at the hub, so it can spin and
steer, and parts are merged by material. Then compressed with `gltf-transform optimize` (meshopt, WebP textures).

| File | Title | Author | License | Source |
|---|---|---|---|---|
| concept-car-v1.glb | Car Concept (changed) | Eric Chadwick, Darmstadt Graphics Group GmbH; based on a CC0 model by Unity Fan | CC-BY-4.0 | https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept |
| concept-car-lod-v1.glb | Car Concept (changed, fewer triangles for phones) | Eric Chadwick, Darmstadt Graphics Group GmbH; based on a CC0 model by Unity Fan | CC-BY-4.0 | https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept |
| retro-car-v1.glb | Cicada - Retro Cartoon Car (wheels split, no interior) | RCC Design | CC-BY-4.0 | https://sketchfab.com/3d-models/cicada-retro-cartoon-car-135b16b4f77249d8ad13185270f94251 |

Licence: https://creativecommons.org/licenses/by/4.0/

- **Concept car.** The Khronos logos, licence plate and textures were removed, because the licence does not cover the
  logos. Hidden parts were dropped, triangles reduced from 213,000 to 29,000, the width narrowed by 8% and the paint
  recoloured. The script is [concept-car.py](../../../scripts/blender/concept-car.py).
- **Retro car.** "RETRO", "CICADA" and the plates are the artist's own fictional marks. Interior and shadow plane dropped.
