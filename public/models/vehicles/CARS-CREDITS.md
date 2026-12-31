# Cars credits

The four cars `ev-coupe-suv`, `grand-tourer`, `saloon` and `roadster` (`<id>-v1.glb` with its `<id>-v1.json`, plus the
light `<id>-lod-v1.glb`, `<id>-far-v1.glb` and `<id>-near-v1.glb` for ambient traffic) were modelled for this project in Blender by script,
on 25 December 2026. The generator is [`scripts/blender/cars/build.py`](../../../scripts/blender/cars/build.py);
`pack.mjs` and `pack.sh` pack the GLBs, [`scripts/cars-near.mjs`](../../../scripts/cars-near.mjs) cuts the near ones from the full models, `check.py` verifies them and `compare.py` renders the previews. All geometry and
flat materials are original work for this portfolio: no downloaded models, textures or logos.

The five ordinary cars of the street (`estate`, `off-roader`, `pick-up`, `people-carrier` and `town-saloon`, each as
`<id>-near-v1.glb`, `<id>-lod-v1.glb` and `<id>-far-v1.glb`) were made the same way on 28 December 2026 by
[`scripts/blender/cars/street.py`](../../../scripts/blender/cars/street.py); `street.sh` builds and packs them.

The hill wagon and the compact SUV are not among them: they come from downloaded models, see [CREDITS.md](CREDITS.md).

The cars above depict no real car. No make, model, badge, logo, grille shape or light signature of an existing car was copied,
and no real car name appears in the files.
