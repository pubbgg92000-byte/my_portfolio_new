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

## Arvind's own cats from SnowDesk

| File | Cat | Source in SnowDesk | Licence |
|---|---|---|---|
| midnight-v1.glb | Midnight, the black cat | `Tools/ClassicCats/Classic.blend`, object `midnight` | MIT, (c) 2026 arvind-m-dev (SnowDesk `LICENSE`) |
| kitten-v1.glb | The kitten (called "kitten Pip" in the ClassicCats notes; shown here as "Kitten" so that it is not mistaken for the tabby Pip) | `Tools/ClassicCats/Classic.blend`, object `kitten-pip` | MIT, (c) 2026 arvind-m-dev |

Made by Arvind in his SnowDesk app: the notes in `Tools/ClassicCats/README.md` say the Blender file captures the app's own cat model
(`FelineModel` and `FelineMotion`, written for the app) as baked mesh shape keys, with its runtime coat colours, and that "no
replacement cats are imported"; the TabbyLab notes say no third-party model, animation, texture or reference photo was used in the
related cats. No image, scan or motion capture is inside the file (it has no images). Added to this site on 25 December 2026.

What was changed, with [build_cat.py](../../../scripts/blender/cats/build_cat.py) in headless Blender (the original file was copied
first and never opened in place): the strand fur (about 16,700 one-face parts) was dropped; Midnight's Santa hat, scarf and bell (the app's
outfit settings) were dropped, since the site has its own hat; the rest was decimated per colour to about 5,000 triangles; the
shape key poses of the steadiest loop of the walk (twelve of them) became morph targets of a clip called `Walk`, and the standing
pose is the base shape; colours were baked to vertex colours so that each cat is one mesh and one material; the cat was turned to
face +Z, stood on the ground at the origin and sized in metres; `head`, `ear1` and `ear-1` nodes were added for the Santa hat.
Then compressed with `gltf-transform` (weld, meshopt, quantisation).

Not imported: Copper the dog and Ember the fox (`Tools/DeskPets`) are not cats. The other cats of the app (Ginger, Mochi, Biscuit)
are coat colours of the same model and do not exist as separate files, so they are not imported.
