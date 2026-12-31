# V4 architecture

The 2D site lives in `components/site`, `content/site.ts` and `content/projects/catalog.ts`. The framework, routes, contact
form, command palette and scroll restoration are the existing ones.

## Content

`catalog.ts` is the one list for the home page, index, case studies, sitemap and link previews. It takes names, links, dates
and stacks from `projects.ts` by slug and adds what a case study needs. `projects.ts` is unchanged because the 3D world reads
it in array order. A slug that exists in only one of them fails the build or a test.

`catalog-types.ts` is separate so browser code never imports the case-study text.

## Styles

`components/site/site.css` is scoped to `.site`. `app/globals.css` went from 127 KB to 5 KB: what is left is the page
base, the command palette and print rules, which `/3d` also uses. Those rules are copied unchanged.

## The object and the stage

One object leads the first part of the home page. It is described twice, from the same measurements:

| Where | What for |
| --- | --- |
| [build.py](../scripts/blender/assembly/build.py) | Blender renders of the hero, the six steps and the closed object |
| [model.ts](../components/site/stage/model.ts) | The live version, drawn in the browser with Three.js. No model file is loaded |

```sh
blender -b -P scripts/blender/assembly/build.py -- RENDERS --px 1700 --samples 160
python3 scripts/site-images.py assembly RENDERS   # hero and closed object
python3 scripts/site-images.py stages RENDERS     # the six steps
```

- [timeline.ts](../components/site/stage/timeline.ts) turns a scroll position into places and angles. It is plain numbers,
  so `tests/stage.spec.ts` checks it without a browser: which parts are in place at each step, no jumps, no text covered.
- [scene.ts](../components/site/stage/scene.ts) holds light, materials, floor shadow and the screens.
- [stage.tsx](../components/site/stage/stage.tsx) connects them to the page. The still picture is in the HTML. Three.js arrives
  after the page has loaded, in small slices, draws the object in the same place and fades in. It draws only while something
  moves, stops when it is out of sight, and lowers its resolution on slow machines.
- It runs only from 861 px wide and 560 px high, with motion allowed, JavaScript on and data saving off. Everyone else, and any
  browser without WebGL, gets the rendered picture of each step beside its text. The same condition is written in `site.css` and
  `stage.tsx`; change both together.
- `BUILT` and `ANGLES` in `timeline.ts` are repeated at the end of `build.py`. Change both, then render again.

## Stories and transitions

[story.tsx](../components/site/story.tsx) tells a project in steps: the pictures share one frame that stays beside the text.
On a phone each step has its own picture. [morph.tsx](../components/site/morph.tsx) lets a case study open out of the picture
that was clicked, with the browser's own view transitions. Without them, links work as usual.

## Font

Archivo, SIL Open Font License, cut to Latin, weights 400–620 and widths 100–114 (39 KB instead of 90 KB):

```sh
fonttools varLib.instancer Archivo[wdth,wght].ttf wght=400:620 wdth=100:114 -o cut.ttf
pyftsubset cut.ttf --unicodes="U+0020-007E,U+00A0-00FF,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2022,U+2026,U+20B9,U+2190-2193,U+2197,U+2212" --layout-features=kern,liga,tnum,mark,mkmk,ccmp,locl --flavor=woff2
```

The root layout still preloads three more fonts (93 KB) that only `/3d` and the command palette use. Moving them would
touch `/3d`, so they stay until that is approved.
