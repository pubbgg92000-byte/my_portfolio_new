# Animal models

| File | Title | Author | License | Source |
|---|---|---|---|---|
| stag-v1.glb | Old Deer Male | Čestmír Dammer (CDmir) | CC0-1.0 | https://opengameart.org/content/old-deer-male |
| doe-v1.glb | Deer Female | Čestmír Dammer (CDmir) | CC0-1.0 | https://opengameart.org/content/deer-female |
| dog-v1.glb | Dog Low Poly (Rigged) | Pomile | CC0-1.0 | https://opengameart.org/content/dog-low-poly-rigged |

Changes made in headless Blender with [deer.py](../../../scripts/blender/deer.py): the parts were joined into one
mesh with one texture atlas, and the size was set in metres. `Graze`, `Look` and `Idle` are trimmed from the author's
clips. `Walk` was made for this site on the author's rig. Then compressed with `gltf-transform optimize` (meshopt, WebP).

The dog was prepared with [dog.py](../../../scripts/blender/dog.py): reduced to about 2,500 triangles, sized in metres and
painted with a white and tan coat. `Trot` and `Idle` were made for this site on the author's rig.
