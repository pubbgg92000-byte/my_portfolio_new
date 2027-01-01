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

## The stickman

A small character stands on the real parts of the 2D pages. It loads after the page and is not needed for anything. See
[stickman.md](stickman.md).

## The drive

The first half of the home page is a road. Scrolling drives a car along it; every stop is a normal section of the page. The idea
and its sources are in [home-drive-plan.md](home-drive-plan.md).

| File in `components/site/drive` | What it does |
| --- | --- |
| [route.ts](../components/site/drive/route.ts) | The road, the stops, the car's pace and the time of day. Plain numbers, tested in `tests/home-drive.spec.ts` |
| [light.ts](../components/site/drive/light.ts) | One set of light values and all materials: sky, street lamps, windows, wet road, lake, cables, turning hoardings |
| [city.ts](../components/site/drive/city.ts) | Builds bridge, houses, towers, signs, trees and granite. The same city on every visit, no model files |
| [scene.ts](../components/site/drive/scene.ts) | Cars, camera, reflections, glow and one frame |
| [drive.tsx](../components/site/drive/drive.tsx) | Connects it to the page: scroll, route bar, "Drive me through", keyboard, fallbacks |

Turning a phone or tablet, or resizing the window, changes the length of the page by thousands of pixels. `note()` and `keep()` in
[drive.tsx](../components/site/drive/drive.tsx) remember the stop, project or section in view and show it again.

- The words of a hoarding are `hoardings` in `content/site.ts`, in the order of `STOPS` in `route.ts`. A test compares them. The earlier stops are `beginnings`, and the chapter names are `chapters`.
- Camera: `poseFor` in `scene.ts` is the view at a stop, `LEGS` in `route.ts` the shot between two. `entry` is the opening glide, `into` the flight into a hoarding before its case study opens. A jump of more than 1.6 stops swaps the place behind `.wipe`.
- Words sit on `.card`: paper colour, so their contrast does not depend on the picture. Only the first stop has white words, on a shade.
- The smaller pages show a still of the same city: the `view` of `InnerPage`.
- The road's bend is written twice, in `route.ts` and at the top of `light.ts`. Change both.
- Three.js arrives after the page has loaded. Until then the opening picture is there, taken from the same scene.
- A slow device first gets fewer pixels, then no reflections, then no glow. Where even that stays under about five frames a second, it gets the plain page at the same stop. Phones start without reflections. It draws only while the
  drive is on screen.
- Reduced motion, no WebGL, no script, data saver, or a window that is too low (under 600 px, or 480 px where it is taller than wide): each stop is a plain section with its own pictures. The same condition is written in `site.css` and `drive.tsx`.
- Stops that are out of view stay in the keyboard and screen reader order. Focus drives to them.
- The two downloaded cars are credited in the footer of the home page.

```sh
node scripts/drive-signs.mjs                          # shop signs and road boards (needs a Mac for the Telugu face)
npm run dev                                           # then, in a second terminal:
node scripts/drive-stills.mjs http://localhost:3000   # opening, closing and small-page pictures; add part of a name to take only those
```

[morph.tsx](../components/site/morph.tsx) lets a case study open out of the picture that was clicked, with the browser's own view
transitions. Without them, links work as usual.

## Font

Archivo, SIL Open Font License, cut to Latin, weights 400–620 and widths 100–114 (39 KB instead of 90 KB):

```sh
fonttools varLib.instancer Archivo[wdth,wght].ttf wght=400:620 wdth=100:114 -o cut.ttf
pyftsubset cut.ttf --unicodes="U+0020-007E,U+00A0-00FF,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2022,U+2026,U+20B9,U+2190-2193,U+2197,U+2212" --layout-features=kern,liga,tnum,mark,mkmk,ccmp,locl --flavor=woff2
```

The root layout still preloads three more fonts (93 KB) that only `/3d` and the command palette use. Moving them would
touch `/3d`, so they stay until that is approved.
