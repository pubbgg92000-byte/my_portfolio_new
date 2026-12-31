# 3D portfolio world

The island at `/3d` gives visitors a choice between a guided museum tour, free
exploration and a directory. Keep the classic portfolio at `/` independently
usable. A visitor should be able to find work, download the résumé and contact
Arvind without learning movement controls.

This document describes the current code, then lists remaining work and
performance targets. See the [README](README.md) for setup and
[AGENTS.md](AGENTS.md) for editing guidance.

## Direction

- Visitors arrive outside the estate gate ([gate.tsx](components/world/gate.tsx)), with the mansion framed behind it.
  Eighteen steps lead up to the portico. The name on the gate and the frieze is
  drawn from hand-made letter shapes in [name-letters.ts](components/world/name-letters.ts).
- `FLOOR_BASE` and `STOREY` in `mansion-rooms.ts` set the height of the building. `STEPS`, `PORTICO`, `LOGGIA` (the
  columned pavilions at both ends of the front) and `GATE` in `layout.ts`, and `TOWERS` (the domed corners of the roof)
  in `mansion-derive.ts`, drive the drawing, the colliders and the camera together.
- The front doors are two arched glass leaves, 6.9 m high ([entrance-doors.tsx](components/world/entrance-doors.tsx)).
  Within 30 m the rooms behind them are drawn; from further off a lit card stands in, the last triangles of the `card`
  mesh. The ground floor of the front has windows down to the floor. Bays with work on their inside show a window from
  outside only.
- Exhibit screens are live. `demo` in `projects.ts` is a silent recording of the public site, made with
  `node scripts/record-demos.mjs [slug]`; use a new version number when you replace one. `live` picks a drawing in
  [live-draw.ts](components/world/live-draw.ts): Mood Clock with the visitor's own time, SnowDesk and OpenFlow.
  [live-screens.tsx](components/world/live-screens.tsx) runs them only in the visitor's room, one video at a time, and
  not at all when the browser asks to save data. The full Mood Clock is served from `public/demos/mood-clock/`.
- The island dresses itself by the visitor's date. [themes.ts](components/world/themes.ts) decides the festival and its
  colours: Christmas (1–26 December), New Year (27 December–6 January), Sankranti, Republic Day, Holi, Ugadi,
  Independence Day and Diwali. On other days only the season shows, with blossom on the wind in spring and leaves in
  autumn. Holi, Ugadi and Diwali follow the moon, so `MOON_DATES` lists them year by year **up to 2031**: add later years
  there, and `tests/themes.spec.ts` checks each against the moon.
- [festive.tsx](components/world/festive.tsx) draws the light strings of every festival and, at Christmas and New Year,
  the dressed fir, snowmen, wreaths and snowfall. The fir and its planters stay all year.
  [season-decor.tsx](components/world/season-decor.tsx) adds flags and greetings, a powder pattern on the plaza, clay
  lamps, kites by day and fireworks after dark (never for reduced motion). Visitors choose a festival, or none, under
  **Settings → More settings**. `/3d?date=2027-10-29&hour=20` shows any day at any hour.
- [rain.tsx](components/world/rain.tsx) draws rain as thin streaks round the camera and splashes on the ground near it, both moved by the shader.
  `DRY` in `festive.tsx` is the roof test that rain and snow share: anything else that falls must use it (`tests/rain.spec.ts`).
  `uRain` is how hard it falls now and `uWet` how wet the ground is, which lasts longer. While it rains, `rainDeck` in `env-sky.tsx`
  closes the sky, wet materials get puddles with rings, and `rain()` in `sound-synth.ts` plays, quieter indoors.
- [window-light.tsx](components/world/window-light.tsx) lets the sun or the moon in through the windows of the room the camera is in, without a
  light source or a shadow map. Each point of a wall or floor looks back along the beam and asks whether it passes through a window
  from `WALLS`, so patches and glazing bars land where they should. Thin sheets show the beams in the air. Furniture does not block
  this light, and the low tier goes without it. A new indoor surface gets it through `withFill` in `mansion-materials.ts`.
- [window-shade.ts](components/world/window-shade.ts) lists what stands in that light: boxes and ellipsoids for the furniture nearest to the camera, the visitor
  and ARIA. Walls and floors ask about them only where the sun lands, so there is no shadow map and no draw call. The shader half is
  [window-beam.ts](components/world/window-beam.ts); `inWindowLight` puts the light on a new material that stands in a room.
- Street lamps ([env-lamps.tsx](components/world/env-lamps.tsx)) lay light on the road and on the kerb or divider beside it, in one draw call.
  It must lie on the ground: laid higher, it covers the feet of whoever stands in it.
- [room-shade.ts](components/world/room-shade.ts) darkens the corners of the rooms: once, at the start, it bakes from the walls and bookcases how much of the light
  from all sides each spot loses, for three floors at three heights, and the shader of everything built into the rooms reads it. A new wall or case is picked up by itself.
- [book-spines.ts](components/world/book-spines.ts) draws the books in the shader of the `trim` material: `stampBook` leaves the number of the book, the face and the place
  on it in the texture coordinates, and `withBooks` turns them into cloth, gilt lines, raised bands, labels and titles. No texture, triangle or draw call is added.
- [lighthouse-beam.tsx](components/world/lighthouse-beam.tsx) is the turning light of the lighthouse: one soft cone that fades with distance, off by day.
- [wet-lights.ts](components/world/wet-lights.ts) puts lamps, car lights and traffic signals in the wet road, drawn out towards the visitor
  (`wetStreak`, `wetShine`). `shines` lists the ground that mirrors; a new street goes in `STRIPS`, or it stays dull. Lawn never does.
- `Outdoors` hides what stands behind the house by its bounds. Anything a shader spreads round the camera or over the island needs
  `userData = EVERYWHERE`, or it vanishes there. Rain, snow and lamp light did.
- The roof is a fourth walkable level (`ROOF` in `mansion-derive.ts`). A spiral stair in the sky lounge leads up
  with E, and Places has a rooftop entry. Pass a height to `insideHall` to tell the roof from the rooms below.
- The landmark is a three-storey mansion with room to grow. Rooms, doors,
  collisions, signs and the floor plan all come from one registry.
- Everyone in the world is human. Do not add robots or film and game characters.
- Open-world games are a reference for movement, driving and street life only.
  Do not use their assets, names, logos or music.
- Night follows the visitor's local time and must stay easy to read.
- Work, résumé and contact stay one click away from every screen.

## Visitor experience

The welcome screen offers **Explore freely** and **Guided tour**, with
direct links to all projects, the résumé, contact, the 2D version and the
lightweight walk at `/3d/walk`. The gear opens sound, movement and camera controls. Expand **More settings** for guide, travel, scenery and display preferences. **Portfolio and extras** holds projects, résumé, contact, the classic site, models, art ticket and credits.

**Settings** (**K** or the gear) holds everything a visitor can set: sound, ARIA, walking or flying, rides, camera,
quality, season, weather, what stands on the screen, and the list of all controls. It is not modal, and the world goes on
behind it, so a change shows at once. The desktop Controls shortcut opens the key list. The mission expands on demand and ARIA appears while speaking.
- [settings-panel.tsx](components/world/settings-panel.tsx) is the panel. Put a new setting there, not in the menu.
- [controls.ts](components/world/controls.ts) lists the keys for the panel and the line. `tests/settings.spec.ts` fails when a key
  that the world listens to is missing from it.
- [screen-text.ts](components/world/screen-text.ts) stores the controls shortcut, compass and visitor count preferences. Sound, quality,
  walking or flying, ARIA and the mission are kept by their own files. Season, weather, wind and camera start afresh on each visit.
- A key pressed together with ⌘, Ctrl or Alt belongs to the computer: `chord.ts` lets go of every movement key, so a screenshot shortcut
  does not land a visitor in flight. Ask `chord(event)` first in any new key handler.

**The sky is the real one.** [app/api/live-weather](app/api/live-weather/route.ts) takes the city Vercel sees for the request, rounds its
coordinates to half a degree and asks Open-Meteo (free for non-commercial sites, no key, named in the settings as it asks). `use-live-weather.ts` reads it
every quarter of an hour. Weather, cloud, rain and wind follow it unless the visitor picks another in the settings; without an answer the sky is clear.
`sun.ts` works out sunrise, sunset and the height of the sun for the day and place, and the season turns round south of the equator. A festival brings
its decorations by the date, but snow only when it snows there or somebody picks it. `?hour=`, `?date=` or `?weather=rain` holds the world still for checking.

**Nothing runs on rails.** `dice.ts` gives every visit seeds of its own; `?seed=7` repeats one. `roam.ts` makes up the ways: errands on the navmesh for
walking groups, bends over the lawn for deer and the big bird, and a `Glider` for the plane, the helicopter, the hummingbird and the boats. Give a new
mover one of these and not a closed path. `tests/roam.spec.ts` and `tests/deer.spec.ts` check that they touch nothing and do not repeat.

| Mode | How it works |
| --- | --- |
| Guided tour | Next and Back move a first-person camera between 13 stops with ARIA. `framedStop` steps back for portrait screens. Visitors can leave at any point. |
| Free exploration | Third person by default; **V** switches to first person. The camera sits on a spring arm that shortens before walls. Click the ground to walk there. |
| Driving | Walk to the car in its bay beside the avenue and press **E** or tap **Drive the car**. Press **C** or the car button to have it drive up to you. A speedometer, exit and sound button appear; touch screens get steering and pedals. **Z** and **X**, or the two arrows on the dash, work the indicators. |
| Car rides | Choosing a place outdoors in **Places** or on the map sends the visitor there by car. The map shows the route, and **V** switches to the driver's seat. **Skip the ride** jumps to the end, any driving key takes the wheel, and **Straight there** in Places turns rides off. Rooms and places within 60 m are reached at once. |
| Map | **M** opens the island map, or the plan of the current floor inside the mansion. Marked places are quick travel: the camera flies there and lands behind the visitor. Any walking key ends the flight. A legend under the open map says what each mark means. |
| Directory | [Directory](components/world/directory.tsx) lists all content as HTML. It is what visitors get for `/3d?fallback=1`, reduced motion, missing WebGL, a lost context or a tier-zero device, and it works without JavaScript. |
| Visit during a deploy | The old page can be served briefly after its scripts are gone. An inline script in the root layout ([stale-page.ts](lib/stale-page.ts)) waits for the new build and reloads, at most twice in five minutes. Inside the world nothing reloads by itself; the model collection shows a message with a reload button. |
| Model collection | Preview downloaded models. Film and game characters are left out. |

| Input | On foot | In the car |
| --- | --- | --- |
| Double-click, double-tap, **W** twice or **↑** twice | Auto-move while walking or flying. Move the mouse or drag on touch to steer. Click, tap or press **Esc** to stop. Manual movement takes over. | – |
| **W A S D** | Walk, relative to the camera | Gas, brake and steer |
| **Shift** / **Space** | Run / jump outdoors, also over low walls and planters (`LOW_TOPS` in `layout.ts`); phones have a jump button | – / drift |
| **1** to **6** | Wave, clap, cheer, look around, check phone, sit on a nearby bench or theatre seat | – |
| **P** | Photo mode | Photo mode |
| Drag | Look | Look around |
| Scroll | Towards the point under the cursor, or back from it | – |
| **E** | Open the nearby exhibit or enter the car | Get out when slow |
| In the sea | **W A S D** swim, **Shift** faster; swim at the pier's ladder to climb it | – |
| In the motorboat | **W** / **S** throttle and reverse, **A** / **D** steer, **E** out when slow | – |
| Touch | Joystick, drag to look (also with the other thumb while walking), pinch to come closer in third person and photo mode, + for car, actions and photos | Steering pad, Gas, Brake, Drift |

## Mansion and tour

[mansion-rooms.ts](components/world/mansion-rooms.ts) is the registry. Its header
explains how to add a room, a picture, a project or a GLB. Run
`npx playwright test tests/museum.spec.ts` afterwards: it checks overlaps, doors,
that every room can be reached, and that each tour stop has a clear view.

Floor heights are 1.5, 8.5 and 15.5 m. Give any indoor place or prompt a numeric
`floor`. [World layout](components/world/layout.ts) uses metres, with north along
negative Z. The mansion is north of the plaza; Project Avenue runs south to the pier.

| Stops | Location |
| --- | --- |
| 1–5 | Welcome, mansion front, entrance hall, Grand Hall, rotunda |
| 6–8 | West gallery, east gallery, video theatre |
| 9–11 | Art salon, timeline corridor, experiments gallery (first floor) |
| 12–13 | Skills Garden, Contact Pier |

## Implementation map

| Responsibility | Code |
| --- | --- |
| Route and device checks | [Page](app/3d/page.tsx) and [StudioShell](components/studio/studio-shell.tsx) show an opening screen at once and start the world when the WebGL 2 and GPU checks pass. Scrolling, clicking or typing meanwhile does not call it off. The list of graphics cards comes from another site, so it gets 1.5 s and then no longer counts. Where the directory is shown instead, a note above it says why and a button opens the world. |
| Scene, menu, panels | [World](components/world/world.tsx), [HUD](components/world/hud.tsx) (map, joystick, driving controls) and [styles](components/world/world.module.css). |
| Hero and camera | [Player](components/world/player.tsx) with the tested physics in [people-player.ts](components/world/people-player.ts). It publishes [playerState](components/world/player-state.ts); read that, not the camera, for the visitor's position. |
| Actions and photos | [hero-actions.ts](components/world/hero-actions.ts) holds the shared state, [photo.tsx](components/world/photo.tsx) the buttons, viewfinder and capture. |
| People | [Human](components/world/people-human.tsx), [visitors](components/world/people.tsx), [ARIA](components/world/guide.tsx) and the [cats](components/world/people-cats.tsx). |
| Lantern Quarter | `quarter.ts` (plan: lanes, houses, rooms, seats, signs, hidden places), `quarter-build.ts` (geometry) and [quarter-view.tsx](components/world/quarter-view.tsx). |
| Mansion | `mansion-rooms.ts` (data), `mansion-derive.ts` (walls, doors, collisions), `mansion-sight.ts` (what a room lets you see), `mansion-*-geo.ts` (geometry) and [mansion.tsx](components/world/mansion.tsx). |
| Vehicles | `traffic-sim.ts` (car following), `traffic-drive-physics.ts` (handling), `traffic-drive.tsx` (the visitor's car) and [driveState](components/world/drive-state.ts). |
| Sound | [sound.tsx](components/world/sound.tsx) generates surf, wind, birds and footsteps. It is off until the visitor turns it on. |
| Environment | `env-*.ts(x)` for sky, ground, roads, trees, water, lamps and city, and [lighting.tsx](components/world/lighting.tsx). |
| Content | [Places](components/world/places.tsx) and [detail panels](components/world/detail-panel.tsx) read [projects](content/projects/projects.ts) and [profile](content/profile.ts). |

### Mission, compass and hosts

- [mission.ts](components/world/mission.ts) lists the six steps. A step ends on
  arrival (`radius`) or when a panel of one kind opens (`opens`). Progress is
  saved in the browser. Mission, compass and visitor count start off. Enable each independently under **Settings → More settings → On the screen**. Hiding the mission pauses progress.
- [mission-route.ts](components/world/mission-route.ts) finds the way through
  doors, stairs and around the house from the room registry, so new rooms work
  without extra data. The beacon, compass and map point at its next waypoint.
- [hosts.ts](components/world/hosts.ts) places the people inside the mansion.
  Run `tests/mission.spec.ts` after moving rooms, steps or hosts.

### People inside the mansion

- `INDOOR_SITES` in [people-indoor.ts](components/world/people-indoor.ts) gives each wing its own two to four visitors
  (one or two on phones). They stand beside the exhibits, never on the visitor's viewing spot or in a tour shot.
  Places to stand come from the room registry, so a new exhibit gets them by itself. A new room needs a line in
  `INDOOR_SITES`: rooms, head counts, a clear spot for two people to talk, and a cast without the host who stands there.
- `AUDIENCE` seats people in the Video Theatre. Visitors can sit in the other armchairs.
- `OUTFITS` in `people-assets.ts` recolours clothes in the shader ([people-outfit.ts](components/world/people-outfit.ts)),
  so the same person can appear in other clothes with no extra download. It works for outdoor visitors too.
- Only wings near the visitor on the same floor are loaded. `canSee` in [people-view.ts](components/world/people-view.ts)
  skips anyone behind the camera or a wall; use it for any new character. Run `tests/people-indoor.spec.ts` after changing rooms.

### Actions and photo mode

- Add an action to `ACTIONS` in `hero-actions.ts` with a free key, and a clip of the same gesture in `people-assets.ts`.
  Moving ends any action. Sitting works within 4 m of a free seat in `SEATS` (park benches, theatre armchairs, and every sofa and chair in the rooms). E also sits down when a seat is within reach.
- The camera is stopped by `cameraBlocked` in [camera-walls.ts](components/world/camera-walls.ts), which knows real heights: door arches,
  curtains, ceilings, stairs and low furniture. Add anything tall and new there. `tests/camera.spec.ts` checks it against the built walls.
- `scripts/stretch-walk.mjs` made the male walking steps longer. Update `STRIDE` when a clip changes.
- Photo mode turns the camera around the avatar, or works as a zoom lens. The picture is copied from the canvas right
  after a frame is drawn and stays in the visitor's browser until they save or share it.

### Keeping things on the ground

- People stand at `groundHeight`. Keep visible ground level with it, including the beach.
- `SURFACE` and `pavedHeight` in `layout.ts` hold the height of every road, kerb, pavement and square as it is drawn. Feet and
  wheels both read them, so change a height there and rebuild the navmesh.
- Furniture gets a soft patch from `contact-shadow.tsx`. Small or hanging pieces are left out in `mansion-derive.ts`.
- If a download hovers, look for stray parts below it, then use `drop` or `groundY` in `MODEL_FIXES` (`model.tsx`).

### Performance rules

- [quality.ts](components/world/quality.ts) picks low, medium or high. The frame
  monitor lowers resolution first, then the tier. The settings can override it.
- Put scenery inside `Outdoors` (`outdoors.tsx`). It skips what the house hides, and
  indoors draws only what shows through open doors (land and sky also through windows).
  It also skips objects only a few pixels tall and characters behind the camera.
- Wrap small static, untextured parts in `Batch` (`batch.tsx`) so they draw together.
  Parts merge only when roughness, metalness, `side` and both shadow flags match, so keep
  those the same within a group and vary the colour.
- Moving things with several shapes and one material share a `BatchedMesh`
  (`batchShapes` in `traffic-vehicles.ts`), as the traffic and the visitor's car do.
- Free geometry and materials with `useDispose`, not a bare effect clean-up. Development
  mode remounts components, and disposing in between makes objects disappear.
- Keep `shadows="percentage"` on the main canvas; three.js no longer has the soft type.
- Budget: under 150 draw calls and 500k triangles on desktop, 200k on phones,
  and one shadow-casting light. Lamps glow; they are not real lights.
- `Model` merges static downloads into one mesh per material, and untextured materials
  with a similar finish into one mesh with vertex colours. `Near` loads
  content on approach and hides it again when far. The mansion draws only the
  current room and those visible through its doors, and hides the outdoors when
  no opening shows it.
- Convert compressed geometry with `toFloat` before applying a matrix to it.
  Quantized positions clip and distort otherwise.
- In development, `?hour=21` fixes the time and `?at=x,y,z,yaw,pitch` pins the
  camera. `window.__worldInfo` holds the renderer's draw statistics.

## Models, textures and attribution

The repository includes optimized assets. Raw downloads in `assets-src/models/`
are ignored by Git and are only needed to rebuild models.

1. Check the original source, creator and usage terms. Add or update the source
   filename, simplification ratio and texture limit in [the optimizer](scripts/optimize-models.mjs).
2. With the matching raw source available, run `node scripts/optimize-models.mjs tree`
   to rebuild just `tree`. Omitting names processes every configured source.
   The script writes Meshopt-compressed GLBs with WebP textures and updates
   [credits.json](public/models/world/credits.json) from embedded metadata.
3. Check the metadata and update [world credits](public/models/world/CREDITS.md)
   manually. Match the model key in [MODEL_URLS](components/world/model.tsx).
   Add a [collection destination](components/world/model-library.tsx) only if
   the model has an appropriate location in the world.
4. Inspect the result in development at `/3d/preview?m=tree`, then check scale,
   orientation, placement and credit text in `/3d`.

The Credits panel reads the JSON and adds the [studio assets](public/models/studio/CREDITS.md).
The [original city building](public/models/city/CREDITS.md), [grass maps](public/textures/ground/CREDITS.md)
and [museum materials](public/textures/museum/CREDITS.md) have separate records.

### Asset decisions to preserve

The October 2026 plan kept the downloaded collection with creator credits,
including models without a landscape placement. Keep its open concerns visible
when reviewing distribution: Sketchfab Standard downloads and the
provenance of the racing-game mountain. Do not add film or game characters, real brands or non-commercial
licences. Removed in December 2026: the Star Wars and Halo models, a real
supermarket, three real cars and a CC BY-NC rhino. Their replacements:

- **Car to drive.** The Khronos concept car without its logos. See
  [vehicle credits](public/models/vehicles/CREDITS.md).
- **Market hall.** `market-hall.tsx` draws it in code, so there is no download or
  licence. Shop names are plain words; keep them that way.
- **Helicopter.** `node scripts/helicopter.mjs <download> public/models/world` packs the transport helicopter of the aviation lawn and the
  light copy that phones and the one in the air use. It paints over the airline's name and the registration, so run it again
  rather than swapping the texture by hand. Each rotor is a node with its hub at its own origin.
- **People from elsewhere.** Kabir, Rohan, Vikram, Meera and Lakshmi are downloads that `scripts/refit-person.mjs` lays on the Rocketbox skeleton: a
  body with Mixamo bone names and a texture per garment becomes one mesh in the atlas layout of `people-shade.ts`, with a light copy.
  The same script can carry the download's own movement over to the shared clips; that is where `Box` (gesture `box`, men only) comes
  from. Lakshmi's saree reaches the ground: hidden folds are dropped, the skirt halves follow each other a little, and `--legs=` borrows
  Elena's feet. Add the person to `PEOPLE`, `OUTFITS` and `CLOTH_LEVEL`, and to `credits.json` when the licence asks for a name.
- **Old cars.** `old-cars.ts` says where the four old cars and the neon coupé stand in the back streets; layout and audit read it, so run
  `npm run navmesh` after a change. `scripts/old-cars.mjs` makes the models. On phones they come within 31 m, out of reach of the rides.
- **Deer.** `deer-herd.ts` decides when they walk, graze and look up, and
  `deer.tsx` draws them. If a walk clip changes, update `NATURAL` so the hooves
  do not slide. Keep the path clear of tree trunks.
- **What the dog and the deer do on top of their clips.** [pet-life.ts](components/world/pet-life.ts) bends a few bones after the
  mixer: the dog sniffs the grass, wags wider for a visitor within 5 m and looks at them; the deer flick each ear by itself and
  watch who comes near. `Spring` gives the overshoot and also swings the cats' tails. The legs belong to the clips, so paws and
  hooves stay put on the ground. `tests/pet-life.spec.ts` covers the maths.
- **What people do on top of their clips.** `Human` runs these after the mixer, for people drawn in full only.
  [people-feet.ts](components/world/people-feet.ts) puts each sole on the ground that is drawn: `soleHeight` in `layout.ts` gives the
  tread, `groundHeight` the slope the body follows, and a foot rests on the highest thing under it. A new stair needs its treads in
  `soleHeight`, drawn from the same function (`stepTop`, `flightTop`). Pass `grounded` to a new person. No clip moves the bone that
  carries the body, and the visitor's bodies name it differently, so use `hipsOf`.
  [people-lag.ts](components/world/people-lag.ts) lets loose hair, hems and the back come after a turn. The numbers travel in a
  spare bone, number 80. [watering-can.ts](components/world/watering-can.ts) is the gardener's can and its water: `prop: "can"` in
  `people-outside.ts`. `tests/people-body.spec.ts` covers all three.

The Blender scripts for the car and deer are in `scripts/blender/`.
The original source inventory and optimization notes are in Git revision `d7070df`.

## Maker Street and the project boards

Maker Street runs east from the avenue to a small café square. Each experiment has a shop with its picture in the window.

- Shops follow the order of `experiments` in `content/projects/projects.ts`. There are eight; for more, raise the count
  of `SHOPS` in `layout.ts` and check that the street still fits (`tests/maker-street.spec.ts`).
- [maker-street.tsx](components/world/maker-street.tsx) builds the whole street as five meshes. Its pictures and signs,
  and those of the project boards, share one texture each through [picture-atlas.ts](components/world/picture-atlas.ts).
- [highlight.tsx](components/world/highlight.tsx) draws the blue rings that show where to stand. They come from
  `INTERACTABLES` in `places.tsx`, so new work gets one without extra code. Give a wide object a larger `ring`.
- `CLEARINGS` in `terrain.tsx` keeps trees out of the way of the work. Add new sights there.
- A part of the island gets its own visitors through a `Site` in `people-crowd.ts`.

## People, animals and the Christmas market outside

- `people-outside.ts` holds everybody beyond the plaza as data. `OUTSIDE_SITES` are areas where people stroll (both beaches, the
  city pavement, the market and the pond). `POSED_SITES` are people who stay put (fishing on the pier, at the café, on the
  loungers, on the hill). `OUTINGS` start on a fixed walk and go where they like, near it, once the navmesh is in (`setFree`): joggers, a family, and a walker with a dog on a lead.
- `people-new-streets.ts` adds the people round the blocks of `more-blocks.ts` to those three lists: strollers in the lanes and at both
  southern corners, pairs on the benches, window shoppers, a couple walking round the block and a runner.
- `people-outside-view.tsx` draws a group only while the visitor is within 58 m (32 m on phones), so the crowd costs nothing
  elsewhere. Phones show fewer people; set `phone` on an entry to keep it there.
- `tree-spots.ts` places the trees and keeps them off those walks, viewpoints and loungers. The tests use the same trees.
- The empty café chairs and loungers can be sat on (`OUTSIDE_SEATS`).
- `sea-life.ts` moves the crabs on the wet sand and the fish that leap beside the pier: three draw calls, near the beach only.
- At Christmas and New Year `festive-market.tsx` adds three wooden huts with sellers, drawn from about 70 m, and `CAROLERS` sing beside the plaza.
  The huts block the way only while they stand there.
- Pip and Saffron wear Santa hats in the Christmas season, and Saffron waits at the middle hut (`people-cats.tsx`).
- `flock.ts` flies three flocks: pigeons on the plaza, gulls on the pier's handrail, starlings over the pond. In the air each bird
  keeps apart, flies the way its neighbours fly and stays with them, round a wandering point. `TREE` lists the reasons to go up or
  come down in order of weight (frightened, night, rested, tired). Pigeons and gulls rest after dark and starlings hide in the reeds.
  `bird-shape.ts` builds the bodies at real size, and `birds.tsx` beats and folds the wings in the vertex shader: one draw
  call for each flock in the picture. A landing spot needs `clear()` ground; `tests/flock.spec.ts` checks every one.
- To add a person: `scripts/blender/people-body.py`, then `scripts/pack-person.mjs`, then an entry in `people-assets.ts`.
- `/3d?at=x,y,z,yaw,pitch` (development only) pins the camera and puts the visitor just behind it.

## City blocks

`city-forms.ts` gives every lot in `BUILDINGS` a shape (house, slab, stepped, corner, twin or podium) and a dress (rows, glass
bands, brick or upright fins). West of the ring road is the old town, mostly brick with pitched roofs; east is the harbour side,
mostly glass. Neighbours differ, except along the ring road, where
eight lots are rows of town houses (see Town houses). Everything is one mesh; the windows, bricks and shop fronts are drawn by the shader in
`env-buildings.tsx`. The lots, colliders and heights stay in `layout.ts`.

- Walls carry `aEdge` (`edges()` in [env-geom.ts](components/world/env-geom.ts)): metres to both upright edges and to the top.
  The shader uses it for corner stones, chipped corners, shade under the ledge and rain marks. Ledges (`trim`) get dentils.
- Windows sit back in the wall by one parallax step, with a sash bar and blinds at different heights. Shop windows show
  shelves 2.2 m behind the glass. All of it is drawn on the same flat boxes and fades before it could shimmer.
- Stepped towers above 34 m end in an Art Deco spire. Keep the calls to `r()` in `city-forms.ts` in their order: one more or
  one less changes the colours of every block after it.
- Glass towers mirror a made-up street 42 m away (`mirrored()`), with every pane hung slightly askew so the picture breaks at
  the frames. After dark `office()` follows the view into the room behind: ceiling panels, desks, screens, a back wall 7 m in.
  Offices are lit a few bays of a floor at a time. Beyond about 100 m both fade to an average.

### Blue hour and light trails

- `envState.blue` peaks some 30 minutes after sunset (and before sunrise): deep blue overhead, pale blue along the horizon, and
  a low warm band over the place where the sun went down. `golden` ends with the sun.
- Moving cars leave light trails after dark, seen from about 25 m and further: white coming, red going
  ([traffic-trail.ts](components/world/traffic-trail.ts)). They are part of the instanced light pools, so they add no draw call.
- Clouds are drawn by their own shader; it ends with `colorspace_fragment`, without which night clouds turn nearly black.
- `<Patch>` in [contact-shadow.tsx](components/world/contact-shadow.tsx) is the soft shade under one person or animal. All of them
  are drawn by `Shades` in one call; do not give a person a shade mesh of their own.
- `<Near indoors={…}>` gives a phone inside the mansion a shorter reach for things that stand far outside.

### Water that mirrors the island

- [shore-panorama.ts](components/world/shore-panorama.ts) paints the towers, trees, mansion, hills and houses on a strip of
  1024 by 192 pixels, as seen from the camera. The water shader reads the strip along the mirrored ray (`shoreOver()` in
  `env-water.tsx`). It adds no draw call and works on phones.
- [shore-mirror.tsx](components/world/shore-mirror.tsx) paints only near the pond or the sea, after a few steps or when the light
  changes, and spreads one painting over several frames. A new large building outside `CITY` needs a line in `shoreThings()`.
- People, cars and boats are not in the strip. `column()` and `row()` must match the shader; `tests/shore-mirror.spec.ts` checks.
- The pond hides its bed only as far as it reflects (`cover`), so the koi show near the feet and the sky further out.
- The beach material takes `tide`, the radius of the waterline: waves run up the sand and leave it dark and glossy.
- The boards over the shops are drawn by the wall shader, one every 7.2 m, with a small lamp every 1.6 m after dark.

## Flying to a place

`fly-in.ts` plans the flight for quick travel: up from the visitor, over the island, and down behind them at the new place. It
tries steeper paths until one is clear of the mansion, buildings, towers and exhibits. A visitor who starts indoors sees the
place from the sky first. Trips indoors, short trips, first person and reduced motion skip the flight.
`tests/fly-in.spec.ts` checks every pair of outdoor places for collisions and for turning too fast. A new tall building or
tower outside `BUILDINGS` needs a line in `TALL`.

## Lantern Quarter

An old town west of Project Avenue: one street, narrow alleys, two courtyards, a banyan square and four rooms to walk into.

- Everything starts in `quarter.ts`. Add a house to `HOUSES` and the walls, collisions, camera, map and tests follow. A house with a `room` is hollow; `solidsOf` cuts its door.
- `LANES` are paved and free to walk. `tests/quarter.spec.ts` walks from the avenue to every lane, room, prompt and hidden place, so a blocked alley fails the test.
- `FINDS` are the five hidden places. Entering one shows a note once per browser.
- Signs are in Telugu and English (`SIGNS`). Have somebody who reads Telugu check new ones.
- The houses are one mesh that is always there. Doors, stalls and furniture are a second mesh sorted by place, which draws only the squares near the camera. In the alleys, `hiddenByTown` skips the whole mansion when the houses cover it.

## What is skipped when nobody can see it

- `outdoors.tsx`: from outside, the garden behind the house shows only where two doorways line up (`through`).
- `mansion-exterior-geo.ts`: each side of the house, and the `porch` (portico, steps, gate) for a visitor who looks into the house.
- `model.tsx`: `small` parts, such as eyes, cast no shadow and disappear when they would be a pixel or two wide.
- `traffic-drive.tsx`: the car's light pools while its lights are off.
- `roomsFromOutside` and `Near` measure distance with height, so a camera high above the house loads no rooms.
- `mansion-sight.ts`: rooms you can see from where the camera stands, through the doorways between. `mansion.tsx` draws only those rooms, and skips furniture, pictures, displays, labels and people behind a wall.
- `model.tsx`: `MODEL_FIXES.far` swaps the plane for a one-mesh copy with baked colours at a distance. The helicopter needs none: it is one
  mesh and two rotors on one material (`MODEL_FIXES.rotors`).
  `MODEL_FIXES.spin` names a node that turns, the plane's propeller. It is taken out before the merge and stays one mesh of
  its own near and far, and `<Model spin>` sets its speed. The plane on show stands still for visitors who ask for less motion.
- `mansion-rooms.ts`: phones load `*-lite-v1.glb` furniture, with under half the triangles.
- `flying.pace` in `fly-in.ts`: halfway through a flight, things are skipped at about twice the usual size.
- `porch-cars.tsx`: the row of cars is a batch, which `Outdoors` can only hide all together, so each car asks
  `behindHouse` (`outdoors.tsx`) for itself and is not drawn from behind the house, or from more than 45 m inside it.
- `Near` keeps what it has shown until 1.2 radii. Give a costly thing (the landmark towers are six draws each) a radius
  whose 1.2 stops short of the plaza, the gate and the avenue, and put details nobody can read from afar, such as the
  pavilion's pictures, in a smaller `Near` of their own.
- `lighting.tsx`: the sky reflection is baked per half hour, weather and quality level. Keep `ENV_SKY` constant: a new element there bakes it again every second.

## Verification and remaining work

- **Automated.** [Smoke tests](tests/smoke.spec.ts) cover the directory. The
  [mansion](tests/museum.spec.ts), [people](tests/people.spec.ts) and
  [traffic](tests/traffic.spec.ts) tests cover layout, movement, driving and
  signals without a browser scene. Also run
  `node --experimental-strip-types scripts/check-world-motion.mjs`.
- **By hand.** Take the tour in both directions, climb to the top floor, drive
  and leave the car, travel from the map, and open and close panels. Repeat at
  phone size, at midnight, with reduced motion and with `?fallback=1`.
- **Targets.** 60 fps on desktop, at least 30 on a mid-range phone, and at most
  15 MB for the first load. Measure on real devices. The Lighthouse script
  excludes `/3d`.
- **Tour.** [tour-webgl.spec.ts](tests/tour-webgl.spec.ts) takes the running tour forward and back, on a machine with a graphics card; CI skips it.

## Objects on pedestals

Seven objects stand for parts of the work: four in the Grand Hall (frontend, backend, AI tools, automation) and one each
in the timeline corridor, the experiments gallery and the theatre. Walk up and press E, or click one, to turn it around
and open the related projects.

- Describe an object in `mansion-objects.ts` and place it with `pedestals` on a room in `mansion-rooms.ts`. The pedestal,
  its plate, collider, prompt and panel follow from that.
- `object-viewer.tsx` is a second small canvas. The world stops drawing while a panel is open, so only one is active.
- Models are CC0 from Poly Haven, credited in `public/models/mansion/CREDITS.md`. Aim for about 6,000 triangles each.
- `tests/pedestals.spec.ts` checks the placement, files, credits and project links.

## Phone budget

Aim for under 200,000 triangles and 100 draw calls per frame on a phone, shadows included, also when it is held sideways. `isPhone()` in `quality.ts` marks a touch
screen whose short side is under 600 px, and the scenery uses it to draw less:

- Island-wide meshes (roads, ground, ridge, houses) go through `<Squares>` (`squares.tsx`): cut into squares of ground in one
  `BatchedMesh`, so only the squares in view are drawn, still in one draw call. What is passed as `small` is drawn in the same call,
  but only within `SMALL_REACH`: phones use it for the low street furniture, which filled the view up the avenue. `Outdoors` also hides single squares behind the
  house or beside a door. The rooms of the mansion are cut the same way in `MergedShell`. Do not use it for a mesh that its shader moves.
- `lensFor` in `view-cone.ts` keeps a sideways phone from seeing wider than a desktop window. Set `camera.fov` through it.
- `userData.size` tells `Outdoors` how big a thing looks when its bounds say otherwise (fountain spray, boat wakes).
- `LITE_URLS` in `model.tsx` lists the lighter models for phones, made with `scripts/simplify-model.mjs`.
- Small parts in a `Batch`, kerbs, benches and signs cast no shadow on a phone. `PHONE_CALLS` in `draw-budget.ts` limits the optional people.
- Sideways phone, 27 December 2026, worst frame of a full turn at 17:36, flying and on foot, 18 places: 184k triangles (museum) and 97 draw calls
  (dock); the city at 21:00 is 185k and rain at the gate 158k. Before these changes: 255k and 123.
- Riding on a sideways phone, 29 December 2026, worst frame of four rides (coast by day and at night, dock, quarter): 91 to 94 draw calls (before: 98 to 104) and 194k to 198k triangles (before: 195k to 201k).
  The scenery alone fell by about ten; `draw-budget.ts` gives part of that back to people. What shares a draw now: all water of the fountain (`tiers` in
  `env-water.tsx`), windmill towers and rotors, the hands and face of the clock, plinth and board of the visitor sign, lamps and trim of the parked row,
  the light of a car's head and tail lamps, and on phones the cabin and trim of the driven car and the hull and rotors of a helicopter (`oneDraw` in `model.tsx`).
- The heaviest frame of every ride is the same: the south end of the avenue, looking up at the house. It went from 194k to 199k triangles down to 174k to
  178k. From anywhere in the box `AVENUE` (`mansion-exterior-geo.ts`) the house leaves out the triangles that turn their back to all of it, trees more than
  60 m away and wholly behind the house are not drawn, and on phones a lamp post beyond 70 m is a plainer shape and the driver casts no shadow while seated
  (the car casts none either).
- A see-through material that shows both sides needs `forceSinglePass`, or three.js draws it twice. `tests/draw-less.spec.ts` looks for it.
- First load: a visitor at the gate downloads nothing of the rooms. `Mansion` fetches the front rooms 4 s later, and the cats come after
  entering. `preloadGround` and the line beside it in `world.tsx` start the first view's files side by side; add a file there when the
  first view needs it. A sideways phone at 20 Mbit/s enters after 4.0 to 4.6 s with 7.2 MB (before: 6.9 s with 12.8 MB).
- Trees and traffic are tested one by one against the view (`view-cone.ts`) on every device, because three.js can only
  cull a whole instanced group. Set `count` back to the full number before computing the bounds of such a group.
- The facade is sorted by side (`sortByFace`) on every device. Sides that face away drop out of the index, with no
  extra draw calls. Anything outside the house must come after the `count` it is given, or it can vanish with a side.
  Railings on the roof are sorted apart (`front rail` and so on), because they show across the roof from high up when the walls below them do not.
  The gate and the pavilion behind `count` have faces of their own (`gate`, `pavilion`), hidden when their box is outside the picture.
  From `FAR` metres away, triangles smaller than `TINY` are left out too: they would be less than a pixel.
- Books on a shelf have no bottom, no back and no side that a neighbour covers (`addBookcase`). They were 21,000 triangles in the library.
- `jumpWatch` in `fly-in.ts` makes the timed checks (`Outdoors`, `Near`, the mansion) run at once when the camera cuts to
  another place. Without it, one place's details are drawn for a moment on top of the next one's.
- Grass is a square of cells that wraps round the camera (`createPatch`). Only the cells in view are drawn.
- Festive bulbs are flat discs that face the camera, two triangles each.
- Shadows cover a smaller area, and cars, lamps, far buildings and kerbs do not cast any.
- A still model with `shadows` is drawn three times close by: its parts, the stand-in that throws the shadow, and the shadow.
  For the two aircraft that was some 50,000 triangles too many, so on a phone they get a soft patch instead (`AIRCRAFT_SHADES` in `city.tsx`).
- On a phone the strollers and the people standing about cast no shadow; the visitor's own figure does. Somebody close by is drawn in full only when it fits in the frame (`sharpFits` in
  `draw-budget.ts`), otherwise in low detail. Everybody starts in low detail, because a group that has just appeared is
  drawn once before its first detail check.
- The rooms of the mansion show through an open outside door from 16 m on a phone and 40 m elsewhere (`reach` in `mansion.tsx`).
  Further off, `buildDoorways` puts a small plain entrance behind each door; without it one looked right through the house. Before,
  the rooms were drawn for a doorway 36 m away, which made 200k to 213k outside the west and east doors.
- Worst frame on 26 December 2026, phone size, 65 spots over a full turn plus the arrival, the 12 heaviest by day and night,
  flying and on foot: 189k. Before, the lawn east of the clock tower reached 241k. Measured in a phone-sized browser window,
  not on a real phone. The live site, nine spots: 195k at most, while arriving along the coast.
  Later that day, with every side of the mansion and camera cuts added: 192k at most, and 196k outside the west door since the pond has reeds and flowers. Three single-frame peaks went away with it.
  At the west door (217k) a new batch of furniture was drawn whole before its first check, so it starts hidden. By the plaza
  (204k) it was a group of new people, so they start in low detail without a shadow. On a cut away from a door (209k) the rooms
  were drawn from the new place, so `Mansion` decides about them in `scene.onBeforeRender`, when the camera is final.
- Avoid materials with `transmission`: a single one in view makes three.js draw the whole scene twice.

Heavy downloads whose split normals defeat the normal optimizer can go through `scripts/simplify-model.mjs`.

## How the car drives itself

`components/world/car-route.ts` holds the roads, the parking bays and the
autopilot as plain functions. `car-trip.ts` holds the current ride, and
`traffic-drive.tsx` runs it.

- Each road is a loop that starts and ends at the junction of the avenue and the
  ring road. Traffic keeps left.
- The ring road's divider is open at `U_TURNS` in `layout.ts`: opposite the hill road, and on the east and west sides. A route
  turns back there only when that saves a real detour (`TURN_COST`), and the same opening leads across to the hill road. The
  road paint, the lamps, the planting, the colliders and the map all read `medianOpen`. `tests/u-turns.spec.ts` drives them all.
  Traffic takes turns through each opening, one car at a time, as it does through the junction (`Path.spans` and `locks` in
  `traffic-sim.ts`): two cars that turned back from both sides met head-on in it.
- The ring road is 16 m wide with four lanes (`RING` and `RING_LANES` in `layout.ts`). `CROSSING` is the one source for the
  zebra, its stop lines and its signal poles.
- `coast-road.ts` is the loop round the island. The layout, the hills, the grass shader, the trees, the map and the car all
  read the same line, so move the road there and nowhere else. Then run `npm run navmesh` and `tests/coast-road.spec.ts`.
  Only the visitor drives on it; ambient traffic keeps to the ring and the avenue.
- No road goes through the estate gate. The way north ends in a turning circle
  outside it, on the carriageway. The mansion and the plaza are served by the
  visitor's bay there (`HOME`); a second car takes the place behind it (`SPARE`).
- Only a car leaving the row on the forecourt drives behind the gate, on the
  driveway. A car left on the plaza does not drive off: once it and its place
  (the bay, or the row) are both out of sight it is put back, and a message says so.
- Bays are chosen from the positions in `PLACES`, so a new place outdoors gets one
  without extra work. `env-roads.tsx` cuts the kerb and paints it. A bay must stay
  more than 3 m from every lane, or traffic will wait behind the parked car.
- A car pulls into a bay forwards over 15 m. The hill road joins the ring only 10 m before
  one bay, so a car coming down drives past that one and reverses in (`reverseIn`).
- The car stops for traffic, the visitor and a red crossing light. If it has waited
  5 seconds for another car it drives on, and if it is stuck for 25 seconds it
  continues from the next clear stretch.
- A car that rolls up to a red light at walking pace always stops, even with its nose on the line.
- A car called from far away appears 60 m up the road and drives the rest.

`tests/car-route.spec.ts` drives between the home bay and every other bay, and
fails if the car touches anything, leaves its lane or does not arrive.

## The hills

`components/world/hills.ts` describes the hills north of the mansion: the peaks,
the trail, the level summit, and where pines, rocks and lanterns stand. The
height is kept on a 2.5 m grid. The ground mesh draws that grid and
`hillHeight` reads the same triangles, so feet and trees meet the grass exactly.
`groundHeight` in `layout.ts` includes the hills.

`hilltop.tsx` draws the ground, the observatory, the telescope (it opens the
directory), the campfire and the trail sign. The boulder, fire pit and picnic
table are CC0 models from Poly Haven. The windmills stand on the other three
hilltops. After changing a peak or the trail, run `tests/hills.spec.ts`: it
walks the whole trail and checks that nothing stands on it.

## Memory

A picture takes graphics memory by its pixel size, not its file size: 2048 px costs 21 MB, 1024 px costs 5 MB.
Files stay in memory once a visitor has been near them, so a tour of every room adds up.

- Run new models through `scripts/shrink-textures.mjs`. Furniture uses 1024 px for colour and 512 px for the
  normal and roughness maps. Small ornaments and distant buildings use 512 px or less.
- Signs drawn on a canvas let go of it after the upload (`releaseCanvas` in `textures.ts`). A room's sign sheet is
  only as tall as its signs need.
- Anything with `dispose={null}` or made with `clone()` has to free its own buffers when it unmounts. That includes
  the bone texture of every person.

Three tours of 18 places took the tab from 526 to about 800 MB on a Mac at 1440 x 900 (December 2026), with no
growth after the first tour. Before, it went from 819 to about 1,440 MB.

## Signs

A door has a sign only when the room holds work or leads to the stairs or out to the garden. Room names are on the
HUD and the map. Cards name the work and leave out how to open it, because the prompt at the bottom of the screen says
so. A painting that hangs in several rooms is labelled once.

## What stops the car

The car uses `resolveCar` in `components/world/layout.ts`. It includes everything
that stops a visitor on foot, plus the avenue walls, mansion steps, crossing
signals, plaza lamps, pier rails and the ring-road median. Visitors can still
step over the low walls and climb the steps.

When you add something a car should not cross, add it to `CAR_BOXES` or
`CAR_POSTS`. Share its position with the drawing code, as `AVENUE_WALL` does, so
the two cannot drift apart. `tests/traffic.spec.ts` drives into each kind from 16
directions and checks that the roads and pier stay open.

## Coasting, bends and where the driver is

- `stepDrive` gives back the energy of a sideways slide, never the speed itself. Adding the speeds up made the car faster in
  every bend with the gas released. `tests/traffic.spec.ts` checks that steering adds no speed, and
  `tests/coast-road.spec.ts` checks the speed round the whole coast road.
- While the visitor is in a car, `traffic-drive.tsx` writes the car's place to `playerState`, so the mission distance, the
  people by the road and the visitor counter follow the drive.

## Glass HUD

Every control on every screen is the same liquid glass: `--lens`, `--lens-ink`, `--lens-soft`, `--lens-rim` for the floating
ones, `--sheet` for the lists and the settings panel. It is set once, near the end of `components/world/world.module.css`. Add a
new control to the first selector there instead of styling it alone. After the look come the sizes with a mouse, then for thumbs.
The wardrobe, photo mode and the card of a finished photo use it too.

- `data-tone` on `<main>` is `day` or `night` from the visitor's clock: clear glass with dark ink, or smoked glass with light ink.
  Use `--lens-ink` and `color-mix` for hover and key caps; a fixed white or dark one disappears in the other tone.
  `--accent` is the first colour of the festival's lights in `themes.ts` and marks whatever is switched on.
- Cards with small print (tour, mission, messages) get a second layer, `--read`, behind the words. Words on cards and
  lists are 12 px or more.
- Blur is used at medium and high quality. The low tier (`data-plain` on `<main>`) gets thicker glass without blur. Reduced
  transparency and higher contrast settings get solid backgrounds. Reduced motion turns the press and entrance effects off.
- Keep words at 4.5:1 or better. Dark asphalt by day and lit windows by night are the hardest places.
- The keyboard ring is white between two dark lines, so it shows on snow, on a hedge and at night.

### Controls on a phone

Touch devices have their own sizes and places at the very end of the stylesheet.

- Controls keep to the corners: walk and Fly on the left, map, actions and up/down on the right. The menu shows signs only; the
  words stay in the page for screen readers.
- What is drawn is smaller than the 44 px a thumb needs, so `::after` (and `::before` on the pad and the wheel) takes touches a
  few pixels around it. Standing at the gate the controls cover 9% of the screen; before, 13%.

The style was inspired by the MIT-licensed Vengeance UI. The CSS is our own, and
no code or dependency was taken from that project.

## Leaves, worn walls and the air between

- A tree is a trunk plus flat cards, each with a drawn spray of twigs and leaves (`leafTexture` in
  [env-trees.tsx](components/world/env-trees.tsx)). A card seen from its edge fades out, or it would show as a green blade.
  `aOpen` says how far out in the crown a point is: the heart is dark and only the outer leaves let the sun through. Bark
  keeps its own coordinates in `aOpen` and `aRand`, so the cracks run along every limb.
- Soft leaf edges use alpha to coverage, which leaves a little transparency in the canvas. The canvas has a black backing
  for that reason. A blend equation would mend it too, but it cost 40% of the frame rate under the trees.
- Houses in the Lantern Quarter carry `aEdge`: metres to both upright edges and to the top. The wall shader wears the
  corners with it, darkens the wall under the eaves, and draws bars, curtains, shade and the sky in the windows.
- [air.ts](components/world/air.ts) replaces the fog of three.js for the whole world: haze from 20 m on, thinner with height,
  warmer towards the sun. It has to be imported before the first material compiles.

## Room labels

Visitors can tell where they are and what each room holds in three ways. All of
them are generated from the exhibits in `mansion-rooms.ts` by
`components/world/mansion-guide.ts`, so a new exhibit updates them.

- **On screen:** `RoomLabel` in `hud.tsx` shows the current floor, room and
  contents. The small map highlights the same room. Both follow the visitor, not
  the camera, and are hidden outdoors.
- **Door signs:** the second line describes the room behind the door, such as
  the project titles or "5 skill groups".
- **Floor guides:** a `guide` exhibit lists every floor with "You are here".
  There is one in the rotunda, on its first floor landing and in the Long
  Gallery. Pressing E or clicking one opens the Places list.

Set `blurb` on a room only when the generated line is not useful. Signs and
guides are part of the label sheet of their room and add no draw calls of their
own. Guide text shrinks to fit when rooms are added.

## Guestbook

Visitors leave a note in the Guestbook Lounge (the wall, E or the Places list)
or in the directory. There is no database:

1. `signGuestbook` in `app/actions/guestbook.ts` checks the note and emails it to
   the owner with the same Resend settings as the contact form. Without
   `RESEND_API_KEY` the form says so and offers an email link.
2. The email contains a line to paste at the top of the list in
   `content/guestbook.ts`. Notes in that file are public after the next deploy.
3. Until then the visitor sees their own note, marked as waiting for approval.
   It is stored only in their browser.

The wall shows the newest three notes and the panel shows all of them. Only add
notes that real visitors sent.

## Hidden extras

None of these are needed to see the work, and nothing announces them.

- **Seven brass stars** (`STARS` in `components/world/secrets.ts`): walking into
  one shows a count and a link to a related project, experiment, skill or career
  step. After the first, Portfolio and extras shows the count and gives a hint for the next.
  All seven give fireworks and gold paint for the car. Progress stays in the
  visitor's browser. Stars are paused during the tour.
- **Key code:** up, up, down, down, left, right, left, right, B, A sets off the
  fireworks. Fireworks wait until the visitor is outdoors.
- **Cats:** clicking Pip or Saffron gets a paw and, with sound on, a purr.

`HiddenStars` draws at most one star, only within 26 m, so the cost is one draw
call. When moving a star, run `tests/museum.spec.ts`: it checks that every star
is on open floor and that the indoor ones can be reached on foot.

## Night glow

`components/world/bloom.tsx` adds a soft halo around street lamps, lit windows,
shop signs, headlights, the lighthouse and the lanterns.

- Only materials tagged with `glowing()` (or `glowRef` in JSX) from
  `components/world/glow.ts` glow. They mark their pixels through alpha, so white
  walls and signs never do. Tag opaque materials only: see-through ones are
  ignored.
- The world itself is drawn exactly as before and the halo is added on top. Do
  not replace this with a full post-processing chain: it would change the colour
  of every sign and picture that skips tone mapping.
- It runs outdoors after dark, at high quality, on devices without a touch
  screen. It costs one copy of the frame and two draw calls. Indoors, by day, on
  phones and at lower quality it costs nothing.

## Search and link previews

Every page except home builds its title, description, address and share image with
`pageMetadata` in `lib/page-metadata.ts`. A page that skips it is shared with the
home page's title and link. `/3d` and `/3d/walk` pass `worldImage`.
The share image, `public/images/3d/share-card-v1.jpg` (1200 x 630), is a photo of
the real world with a caption. Save a new one under a new file name, because
images are cached for a year. `/3d` also lists the projects as structured data.

## Residents, ARIA and the navigation mesh

- **The mesh.** `nav-source.ts` turns the ground, the floors, the stairs and every collider into triangles. `npm run navmesh`
  (`scripts/build-navmesh.mjs`, navcat) bakes them into `public/models/world/navmesh-v1.json`: 403 tiles, 8,188 polygons,
  336 kB, about 105 kB compressed. [The test](tests/nav.spec.ts) fails when the file is older than the layout, so run the
  command after moving a wall, a stair or anything that blocks the way. The rooftop is left out: only the lift goes there.
- **What is solid in it.** The boxes of `layout.ts` and the mansion, the round things in `FIXED_CIRCLES` as polygons that hold
  the whole circle, every tree trunk (`treeColliders`) and the Christmas huts in or out of season. It never reads
  `CIRCLE_OBSTACLES`, which changes while the world runs, and it loads `car-route.ts` first, because the parking bays cut
  the pavement when that file loads.
- **Questions.** `nav.ts` loads the file once the visitor has entered and answers four: the nearest point, a route, whether a
  line is clear, and a random point nearby. People on foot pay five times as much for the carriageway, so they keep to the pavement.
- **Walking.** `walker.ts` is a yuka `Vehicle` with two steering behaviours, one that follows the route and one that keeps
  people apart. After every step it is pushed out of walls and of other people and set on the ground, and its heading follows
  its feet, so nobody glides sideways. A walker that is stuck for 2.5 s asks for a new route.
- **ARIA** (`aria-mind.ts`, drawn by `guide.tsx`). Off the tour she meets the visitor and then stays beside them at 1.7 m, a
  step ahead on an upright phone so that she is in the picture. She keeps out of doorways and out of the camera's line of
  sight, walks, jogs or runs to catch up, and re-appears just out of the picture when she is left more than 34 m behind or
  on a floor she cannot walk to. She says what is near once a visit (`aria-talk.ts`: rooms, exhibits, the finds of the
  quarter, shops, places). `aria-card.tsx` shows her words with “Take me there”, “Details”, a speaker and a way to send her
  off; `G` sends her away and calls her back.
- **Memory.** `visit.ts` keeps the number of visits, the last places and exhibits, and the guide and speaker choices in
  `localStorage`, and nowhere else. A returning visitor is greeted differently and offered the last stop.
- **Residents** (`townsfolk.ts`, drawn by `townsfolk-view.tsx`). Thirteen named people with a home, a trade and hours. Each has a
  yuka `Think` brain with evaluators (duty, sights, company, rest, home time, queueing), `Vision` and a `MemorySystem`. The town
  ticks them in turn, every 0.2 s near the visitor and every second beyond 60 m, and finds neighbours with yuka's cell
  partition. They greet the visitor once, step out of the way, back off from a moving car, sit on free benches, queue at the
  café kiosk and talk in pairs with the lines in `CHATS`. A museum guide leads two listeners through the galleries. Tap a
  resident for their name and trade. At most five are drawn, one on a phone, nearest first.
- **Cats** (`people-cats.tsx`) roam on the same mesh round their home.
- **Limits.** Laughing and surprise have no captured motion; words and a turn of the head stand in. Spoken captions use the
  browser's own voices and were not checked by ear. No real phone was used.

## Room in the frame for optional people

- `draw-budget.ts` keeps the optional people inside the budget. Each frame it takes the renderer's count of the frame before,
  subtracts what those people cost in it, and holds the rest (the place itself) at its recent worst, easing down by two draw
  calls a second. ARIA's body is counted; her cast shadow, each resident (body first, shadows after) and the dog ask `take()`
  and go without when the frame is full: 142 draw calls on a desktop, 178,000 triangles on a phone. A resident who does
  not fit in full detail on a phone is drawn in low detail before being left out. The strollers and the people standing
  about outside (`Visitor` in `people.tsx`) are counted within 30 m and ask beyond it; the birds ask last (`birds.tsx`, and
  `Flyer` in `traffic.tsx`). Whoever is mounted first asks first.
- The worst frame of a place depends on where the visitor has been: `Near` holds what it has shown until 1.2 radii, and
  rooms stay loaded. Measure a place on arrival and again after the terrace and the pavilion.
- `Shades` in `people.tsx` draws the soft patch under every group of people in one instanced mesh for the whole world;
  `CrowdShades` only hands in a group. This took nine draw calls off the busiest views.
- The three windmills are two instanced meshes (`Windmills` in `climate.tsx`).
- Worst frame over a full turn, production build, 25 December 2026 (triangles / draw calls). Each place is measured
  flying and on foot and the table shows the worse of the two. The gates are 150 draw calls on a desktop and 200,000
  triangles on a phone; the worst of the sweep is 148 and 196k.

  | Place | Desktop, 20:00 | Desktop, 13:00 | Phone, 20:00 | Phone, 13:00 |
  | --- | --- | --- | --- | --- |
  | Entrance | 416k / 148 | 395k / 143 | 178k / 99 | 172k / 99 |
  | Estate gate | 398k / 143 | 379k / 141 | 178k / 94 | 170k / 89 |
  | Entrance hall | 381k / 144 | 383k / 145 | 196k / 104 | 186k / 101 |
  | Grand Hall of Mirrors | 375k / 142 | 378k / 141 | 168k / 99 | 168k / 97 |
  | Skills garden | 433k / 144 | 368k / 138 | 185k / 100 | 185k / 97 |
  | Terrace | 387k / 144 | 389k / 144 | 181k / 97 | 185k / 94 |
  | Plaza | 417k / 138 | 439k / 130 | 187k / 84 | 187k / 83 |
  | Forecourt and the row of cars | 417k / 143 | 397k / 140 | 194k / 96 | 192k / 91 |
  | Experiments pavilion | 436k / 147 | 443k / 146 | 179k / 85 | 180k / 83 |
  | Lantern Quarter | 400k / 136 | 400k / 133 | 174k / 92 | 174k / 89 |
  | Beach | 374k / 136 | 373k / 134 | 176k / 97 | 176k / 96 |
  | City | 417k / 137 | 410k / 130 | 183k / 91 | 184k / 89 |
  | Maker Street | 392k / 146 | 397k / 145 | 179k / 105 | 182k / 103 |
  | Park | 462k / 141 | 401k / 131 | 173k / 81 | 168k / 79 |
  | Observatory | 339k / 128 | 341k / 124 | 175k / 86 | 175k / 85 |
  | Hilltop car park | 341k / 121 | 339k / 115 | 169k / 85 | 172k / 83 |

- In development `window.__world.draws` shows the place, the room left and what was handed out.

## Speed readout, bus stop, banners and chats

- **Frames per second** in the settings, or `?stats` in the address, shows frames a second, draw calls and triangles
  (`frame-stats.tsx`). It is plain HTML and adds nothing to the picture.
- `bus-stop.tsx` draws the shelter beside the ring road, close by only. Its place, colliders and bench are `BUS_STOP`,
  `BUS_STOP_BOXES` and `BUS_STOP_SEATS` in `layout.ts`. No bus runs.
- The two banners of the front hang between the columns in `mansion-exterior-geo.ts`. They are part of the existing velvet
  and gold meshes, so they cost no draw call.
- The windscreen mirror is drawn only in the seat view. It reflects the sky and ground of the environment light, not the
  cars behind: a true reflection would draw the world twice.
- In `townsfolk.ts` a third person may come over to two who are talking (`Chat.invite`, `Joining`). The three-way lines
  are `TRIOS`; the one who joins speaks first.

## The wardrobe

- It stands in the Master Bedroom on the second floor: press **E** in front of it or click it. The same panel opens from
  **Change clothes** in the actions menu and **Wardrobe** in Portfolio and extras. Places lists "Master bedroom & wardrobe".
- He has eight attires (`ATTIRES`): the suit, a kurta, a denim jacket, a polo, a hoodie, a shirt, a sweater and a tee. All but the
  suit are bodies of their own (`hero-*-v1.glb`, about 0.8 MB, made with `scripts/blender/hero-attire.py`), and only the
  one he wears is downloaded. While another loads he keeps the clothes he has on.
- Every visit brings another attire, in the order of `ROTA`, and never the one he wore last. A reload in the same tab is the same
  visit. The welcome card shows it and can change it. **A new outfit on every visit** in the panel switches this off.
- `wardrobe.ts` holds the outfits, the colours of each piece (jacket, trousers, shirt, tie, shoes), the three cloth patterns
  and the store. The choice is kept in `localStorage` (`world-wardrobe`); anything unknown in there gives the original clothes.
- `hero-dress.ts` recolours the cloth of the suit in the character's own texture in the shader, so other clothes cost no download and no
  draw call. It applies wherever the visitor's body is drawn: on foot, in the cars, in the boat and in photos.
- The panel (`wardrobe-panel.tsx`) uses photo mode to hold the character still, facing the camera. A drag shows his back.
- The furniture itself is `addWardrobe` in `mansion-room-geo.ts`, merged into the room like the bookcases.

## Light on people

`people-shade.ts` adds to the standard material what skin, hair and cloth need: warm light where it fades on skin, reflected
light on faces in the shade, a soft edge on cloth and a sheen along the hair. Everybody's material goes through it
(`dressed`, `dressHero` or `shaded`). It costs no texture, triangle or draw.

## Walking round the parked car

The navigation mesh does not know the visitor's car. `car-walk.ts` leads ARIA round its corners (`aroundCar`). Where a hedge
stands against her door (`passengerSpot`), she waits until the visitor sits, then gets in on their side, and out the same way.
After getting out the camera looks along the car (`exitView`), and the parked car stops the camera arm. `tests/car-walk.spec.ts`
tries the avenue bays that have a hedge.

## Head room in the cars

`roofDriver` and `roofPassenger` in `garage.ts` are the heights of the lining inside, and `tests/cars.spec.ts` keeps every
seated head under them. The red concept car is only 1.05 m high inside, so its driver sits on the floor pan. Its windows are
painted, not glass, so its seat view looks from the top of the canopy (`view`) and has no mirror.

## Swimming and the motorboat

- `afloat.ts` holds the rules without React or three.js; `tests/afloat.spec.ts` runs them against the real layout.
  `<Player>` steps the swimmer and the boat, `swimmer.tsx` moves the arms and legs, `boat-view.tsx` draws the boat.
- The visitor wades until the water is 1.25 m deep and swims from there: a breaststroke while moving, treading water
  while still. Feet find the ground again at 1.1 m. The sea ends 420 m from the middle of the island (`SEA_REACH`),
  and the camera looks over all of it.
- The way out of deep water is the beach or the ladder on the west side of the pier (`LADDER`), up and over the rail.
  It stands before the contact booth: the booth fills the pier from rail to rail, so the deck behind it leads nowhere.
- The motorboat lies on the east side of the pier (`MOORING`). **E**, or the button, gets in from the deck or the
  water. Getting out leads onto the pier, into the shallows or into the sea, whichever is there, and only when slow.
  The boat stops at the pier, the shallows, the small island and passing boats. Left out at sea it returns to its
  mooring once the visitor is more than 170 m away from it.
- Flying, calling the car and quick travel all work from the water and from the boat.
- Shallow water shows caustics, the light that waves focus on the sand, and small bubbles that rise and pop. Both are in
  the water shader (`env-water.tsx`), fade out 75 m and 22 m from the camera, and add no draw calls or triangles.
- The hills behind the sea are drawn from one outline in `ridge-shape.ts`. The mesh (`env-ridge.tsx`) and the mirror
  image in the water both use it, so change the outline only there. The mirror is worked out in the water shader and
  shows the hills and the sky, not the island: a true reflection would draw the world twice.
- Mist lies on the water while the sun is low, and cloud shadows drift over the ground by day (`env-materials.tsx`).
  Neither adds a draw call or a triangle.
- The pond freezes over while Christmas or New Year is on, by date or from **Settings → More settings**. The ice grows from the bank
  in about four seconds and thaws the same way (`freezes` and `pondIce`). It changes how the pond looks, not where people
  may walk. The sea and the fountain stay open, so swimming and the boat work all year.
- The boat is one draw call, its wake a second one while it moves. Walkers and ARIA stay ashore: the navigation mesh
  ends where wading ends.

## The mouse ring

Browsers hide the system pointer while keys are held, which is all the time when driving. `cursor.tsx` draws a ring at the
mouse on screens with a mouse: a full ring over the 3D view, only its dot over the page's own controls. It beats while the
keyboard is in use and the mouse has been still for 0.9 s (`cursor-state.ts`). Nothing hides or locks the real pointer:
looking is a drag. `Esc` releases a pointer lock should anything else have taken one, and clears a hand cursor left behind
by a hover. The car's panel says how to find the pointer and how to get out.

## Flying and walking

The world opens in free flight: the visitor hovers 6 m above the avenue, a little ahead of the entrance spot, looking at
the mansion. The choice between flying and walking is kept in `localStorage` (`world-move`); a link to a room starts on
foot. `F` or the Fly button switches (`fly-hud.tsx`); the footer line shows the keys of the current mode.

| In flight | |
| --- | --- |
| `W A S D`, arrows | along the view and sideways |
| `Space`, `Shift` | up, down (two round buttons on phones) |
| drag | look; the pointer is never locked |
| wheel | a push towards the point under the cursor, or back from it (`zoom-point.ts`) |

- `fly.ts` holds the motion, without React. Speed follows the keys with an exact first-order lag, so it never overshoots
  and feels the same at 30 and 144 frames a second. Top speed is 18 m/s and falls to 6 m/s near the ground.
- Every sub-step (at most 1/45 s, shorter when fast, so that none is longer than the camera's own radius) ends with `pushOut(position, 0.6)` from `solid-bvh.ts`: a `three-mesh-bvh` tree of the
  buildings, trees and posts keeps the camera out of them. It also stays 1.2 m above the sea, under a soft ceiling at
  120 m and inside a soft wall off shore.
- Flight cannot enter the mansion, so rooms never load from the air. To go in, land and walk.
- Landing glides to the ground below, or to the nearest ground that can be stood on when that is a roof, water or an
  obstacle (`landingSpot`). Taking off rises 3 m from where the visitor stands, outside only. Both keep the heading.
- `playerState.fly` is true in flight; `playerState.y` is then the camera's height and `playerState.ground` the land
  below. ARIA, the residents, the sounds and the cars read these.
- Picking a place in flight ends in a hover above and behind it. A place that this does not show well (a tree, a wall
  or too steep a view) has its own `hover` in `PLACES`: where the camera stops and what it looks at. `tests/fly.spec.ts`
  checks them all. The tour and a car put the visitor on foot. Other code
  asks for that with `requestMove({ fly: false, persist: false })`.
- The places list goes “Straight there” for a flier and “By car” for a walker until the visitor picks one of the two
  (`byCar` in `world.tsx`): somebody in the air is not pushed into a car.
- `F` during a flight to a place ends that flight where it is and then lands or takes off (`endFlight` in
  `player.tsx`), so the key is never swallowed and the tour's request to walk is never dropped.

## Sounds

Every sound is made in the browser with the Web Audio API; there are no audio files (`AUDIO-CREDITS.md`).

| File | What it does |
| --- | --- |
| `sound.tsx` | the master: silent until the visitor turns sound on, pauses when the tab is hidden, keeps the old ambience |
| `sound-store.ts` | `{ on, volume }` in `localStorage` (`world-sound`); `N` turns it on and off |
| `sound-surface.ts` | `surfaceAt(x, y, z)`: marble, stone, carpet, wood, concrete, asphalt, grass, sand or gravel |
| `sound-synth.ts`, `sound-mix.ts` | the synthesised steps, engine, whine, tyres, squeal, door, horn and bump; 16 voices at most |
| `sound-world.ts` | what plays when: steps from `onStep` (`steps.ts`), the car from `driveState` and the events in `car-events.ts` |
| `sound-listener.tsx` | inside the canvas: the listener follows the camera |
| `sound-controls.tsx` | the mute button and volume slider in the settings |

Steps come from the heel strikes of the animation; in first person a stride timer stands in (0.72 m walking, 1.1 m
running). Nothing plays while standing, flying or driving. Other people's steps are heard within 12 m, four at most. The
nearest three ambient cars hum. Birds that go up together clap their wings, and a gull calls (`BIRDS_EVENT`). Levels were set without listening and need a pass by ear.

Sound is off on a first visit. `N`, the button in the settings or the one in the car's panel turns it on, and only then is
an `AudioContext` made; turning it off closes it. A hidden tab suspends the context and showing the tab again wakes it
without waiting for a key or a click. The footer line and the welcome card name the key. There is one
context for the whole world: the car's sounds come from `sound-world.ts`, and the hum that `traffic-drive.tsx` used to
make in a context of its own is gone.

## Visitor counter

The site has no store on a server (the guestbook is an email that is approved by hand), so no number counts everybody.
`visit.ts` counts visits from this browser, once for each tab session. `visitor-count.ts` keeps the census of who is in
the world now: the visitor, ARIA and the people being simulated, by museum, city and beach, refreshed twice a second at
most. The chip under the name plate (`visitor-counter.tsx`) and the board inside the gate (`visitor-sign.tsx`) show both
with the same wording: “Your visits · counted in this browser” and “People in the city now · you, ARIA and the
residents”. Neither suggests that other visitors are online.

## Streets and parked cars

`street-surface.ts` draws the wear of the roads and pavements in the shader: tar in the cracks, filled trenches, wheel tracks, oil,
manhole covers, drains, granite kerbs, slabs of different stone, and the leaves that gather at the kerb (`leaves` of each season in
`terrain.tsx`). It costs no draw call. The geometry needs the attribute `street` (`streetAt` in `env-geom.ts`), which says how far a
corner is from the middle of the road or from the kerb, and how far along. Road paint wears in `useMarkMaterial` (`env-roads.tsx`).

`street-parking.ts` holds the rows of cars that always stand along the avenue and the ring road. `layout.ts` takes their colliders from
it, `car-route.ts` the bays, and `traffic.tsx` draws them in the batches of the traffic, so they cost triangles only. After changing
a row, run `npm run navmesh`; `tests/street-parking.spec.ts` checks that lanes and marked bays stay clear.
`LANE_ROWS` are the rows in the lanes behind Maker Street and beside the corner blocks. No traffic goes there, so they are no bays.
They are drawn up to half as far away as the others, and people walk on the free half of the lane (`people-new-streets.ts`).

The five ordinary cars (estate, off-roader, pick-up, people carrier, older saloon) come from `scripts/blender/cars/street.py`, built and
packed by `street.sh`. They are only seen from outside, so they have the files `near`, `lod` and `far` and no full model. Some of the
moving traffic uses them too.

Two more, the hill wagon and the compact SUV, are downloaded models (CC BY, see `public/models/vehicles/CREDITS.md`) turned into the same
form by `scripts/blender/cars/downloads.py`: no badges or plates, the six materials of the street cars, hidden parts dropped, wheels about
their hubs. `downloads.sh <folder with the originals>` rebuilds and packs them; the originals stay outside the repository.

## Town houses

Eight lots beside the ring road (|x| = 150) hold rows of four houses each: brick, brownstone, limestone, and a shop in most rows.

- [`terrace.ts`](components/world/terrace.ts) holds the numbers: the houses, their front yards, the paving in front and what stands
  on it. `layout.ts` takes the lots, the colliders and the ground height from it, `tree-spots.ts` the street trees.
- `terrace()` in `city-forms.ts` adds the parts that stick out: cornices, steps, railings, fire escapes, awnings, flower boxes and
  water towers. `terrace-shader.ts` draws the rest on flat walls: brick courses, sash windows, doors, shop shelves and the ivy,
  which follows the season. The railings are flat strips whose bars the shader cuts out; phones do not draw them.
- `terrace-furniture.ts` builds the tree pits, bins, post boxes, hydrants, benches, tubs and boards as one `<Squares>` mesh.
- A new piece goes in `PIECES` with its size in `PIECE_SIZE`; its collider and its line in the solid audit follow from that. Run
  `npm run navmesh` afterwards. `tests/terrace.spec.ts` checks that doors, walks and pieces stay clear of each other.

### Light from shops and doors

[`front-lights.ts`](components/world/front-lights.ts) works out where shop windows and front doors light the pavement after dark: every
town house, and every side of a city block that has pavement before it. `env-lamps.tsx` draws them in the mesh of the street lamps' light,
so they cost six triangles each and no draw call. Beyond the kerb a second piece lies on the lane, 10 cm lower. New houses in `TERRACES`,
`NORTH_ROWS` or `BUILDINGS` get their light by themselves; `tests/front-lights.spec.ts` checks that it stays on the pavement.

In the wet the same quads reach out to `MIRROR_REACH` and show the lit window itself: the shader follows the mirrored ray from the
ground to the wall. Past the kerb this goes on over a lane (`lane`), never over grass.

### Winter in the streets

- Snow lies ragged along kerbs and walls (`drift()` in `street-surface.ts`) and grows with `uSnow`. On a pavement the second number of
  the attribute `street` is 100 plus the metres to the wall, or 0 where there is none.
- Oaks swap their leaf picture for bare twigs (`leafTexture(false, true)`), drawn the first time a winter asks for it. Shrubs keep leaves.
- No fallen leaves in winter, no gourds in the tree pits and no blossom in the tubs.
- `lying()` in `env-buildings.tsx` puts snow on whatever of a building faces up, and a white lip along the upper edge of cornices, steps and
  landings. It slides on an awning and leaves the lower edge of the cloth bare. Window sills get theirs in `facade()` and `townHouse()`.
- The window boxes hold evergreen sprigs in winter: a part with `bloom` in `city-forms.ts` changes colour by `uWinter`.
- The clipped trees of the entrance are evergreen (`snowyLeaves()` in `entrance-avenue-view.tsx`): a darker green in winter, snow on top,
  and after dark a net of small warm lights drawn by the same shader, without a draw call of its own.
- Snow on the ground has drifts, blue hollows and a few tufts showing through (`snowHeight` in `env-materials.tsx`). It lies from the first
  frame; only a change of weather is seen happening. It throws light back up (`hemiGround` in `env-state.ts`), and `EnvSky` mirrors road
  and snow below the horizon, not grass, or every car looks olive.
- Snow lies on the roofs and bonnets of the cars in traffic and in the parking places (`snowed()` in `traffic-vehicles.ts`).

### The north row and the avenue

[`north-row.ts`](components/world/north-row.ts) adds three more lots north of the ring road, east of the avenue, and the bins, news boxes,
hydrants, post boxes and the phone booth beside the avenue. The houses are worked out in the frame of `terrace.ts`, as if they stood in
the east, and `north()` swaps x and z so that they face south. A part that points along x carries `swap`, which `env-buildings.tsx`
applies to its geometry; the shader does the same for every town house with |x| < 125.

- The lots come last in `BUILDINGS`, so the blocks before them keep their looks.
- The side wall at the end of a row has windows and ivy (`GABLES` in `terrace-shader.ts`, worked out from the lots).
- `tests/north-row.spec.ts` keeps the pavement open, the bus stop clear, and the way from a visitor to each project board free.
- West of the avenue the Lantern Quarter begins right behind the verge, so no row fits there.

### The added blocks

[`more-blocks.ts`](components/world/more-blocks.ts) holds six more city blocks in world coordinates: three between the north row and
the shops of Maker Street, one at each southern corner of the ring road, and one on the empty lot in the north-east.

- They come last in `BUILDINGS` and name their own shape and dress, so no other block changes. `loft` (a brick warehouse) and `garden`
  (storeys that step back behind hedges) are shapes of `city-forms.ts` that only these blocks use.
- Their pavements, lanes and pieces join those of `back-streets.ts`, and the walls the mesh of the city: no draw call was added.
- `MORE_BARE` keeps grass, trees and the bushes behind the shops off their streets. Add a box there with every new lot or lane.
- Keep the number of tree pits even, because phones plant every other pit of the whole list.
- `tests/more-blocks.spec.ts` walks from the ring road through to Maker Street and keeps the view of the lighthouse free.

## Back streets

Every city block stands on a raised pavement, with 4 m lanes of asphalt between the blocks. [`back-streets.ts`](components/world/back-streets.ts)
holds the numbers: `SLABS` (a kerb all round), `STRIPS` (the same paving without one), `LANES`, `STREET_PIECES` and the ball court on two
empty lots of the old town. The lanes are for walking; no traffic uses them.

- `back-street-geom.ts` draws the ground into the road, paving and paint meshes of `env-roads.tsx`, so it costs no draw call.
- `layout.ts` reads heights (`backStreetAt`) and colliders from the same file, `env-grass.tsx` where no tufts grow (`BARE`).
- The pieces share `Piece`, `PIECE_SIZE` and the builders in `terrace-furniture.ts` with the town houses: skips, news boxes, phone
  booths, crates, a food cart and the hoops are new. The fence is `FENCE` in `city-forms.ts`; phones draw its posts and rails only.
- The lots are listed by hand because `layout.ts` imports this file. `tests/back-streets.spec.ts` fails when a block has no pavement,
  when two pieces of ground overlap, or when something blocks a lane. Run `npm run navmesh` after a change.

## Ambient traffic

`AmbientTraffic` in `traffic-sim.ts` gives each car somewhere to go: it arrives at the far end of the avenue, drives to a
free marked bay, parks for a while, then takes another bay or leaves, and a new car arrives later. Cars keep to the ring
road and the avenue south of it: none drives on the road to the gate, the plaza or the forecourt. They stop at the stop
line on red, yield to anybody on or stepping on to a crossing, brake for people on the road, pass a junction one at a
time, and sound a horn (`CAR_HORN_EVENT`) after waiting more than 6 s, at most once in 20 s over the island. Every car
has a seated driver on the right-hand side, merged into the car's own batch.

A car that is left standing on the road (`LEFT_THERE`, 4 s), such as the visitor's, no longer holds up a lane. The next
car stops 12.5 m behind it (`ROUND_ROOM`), waits until the lane beside it is free and goes round: `goRound` in
`traffic-round.ts` bends the car's own path out and back. A car that stopped too close reverses first, and one whose bay
is blocked takes another. Nobody enters a junction or a U-turn opening while the way out of it is full.
`tests/traffic.spec.ts` leaves cars in each kind of lane.

## Cars to drive

| File | What it holds |
| --- | --- |
| `indicators.ts` | the indicator lever (it goes back by itself after the turn), the blink, and the side the autopilot signals before a junction |
| `garage.ts` | the cars (`CAR_SPECS`), where each one is (`whereabouts`, `fleet`), the row on the east forecourt (`PORCH_CARS`: concept car, grand tourer, saloon, roadster), the driveway from it to the avenue and the paving under both (`forecourtMesh`) |
| `porch-cars.tsx` | the row as four batches (paint, trim and metal, glass, lamps) and the `Forecourt` (apron, bay lines, driveway): five draw calls |
| `traffic-drive.tsx` | getting in and out (`E`, the prompt names the car), driving, the horn (`H`), the seat view, “Bring my car here” |
| `traffic-drive-physics.ts` | what stops a car: `driveObstacles`, which the residents read as well |
| `tyre-marks.ts` | the marks of a sliding car: one joined ribbon for each rear wheel, the oldest piece reused first, one draw call once there are any |
| `drive-state.ts`, `car-events.ts`, `ride.ts` | what the rest of the world may read: speed and steering, door, horn and bump events, the passenger seat |

The electric coupé SUV is the visitor's own and waits in its bay beside the avenue; the other four stand nose out in
front of the pavilion, clear of the steps, the doors and the plaza. Every car is original work without a maker's name,
badge or logo; `public/models/vehicles/CARS-CREDITS.md` says how each was made.

- **Models.** `scripts/blender/cars/build.py` builds each car in headless Blender (`.blend` sources stay in ignored
  `assets-src/`), `check.py` measures it and `pack.sh` writes three files per car to `public/models/vehicles/`: the full
  model, `-lod` and `-far`. `node scripts/cars-near.mjs` then cuts `-near` (about 5,500 triangles, 75 KB) from the full
  model: `ModelFleet` fetches these once a passing car comes within 70 m and draws them for the two nearest cars, in the
  batches that are there already, so they cost no draw call (`traffic-near.ts`). The JSON beside them carries the measurements the code needs in metres: seats, the driver's
  eye, the steering wheel, doors, roof heights and the triangle count.
- **Wheels.** Every model carries its right-hand wheels already mirrored, with the rim on the outside, so `turnWheel` never
  turns a side round. The light models' own wheels have six or nine sides and are off their hubs: `plainWheel` takes their
  place (24 sides, 18 for parked cars and 12 for traffic on phones). The front wheels show 60 % of the steering angle
  (`SHOWN_LOCK`), or the tyres would stand outside the bodywork. `tests/car-wheels.spec.ts` checks the rims of every model.
- **Feet.** `CABIN_FLOOR` in `garage.ts` holds the floor height of each car, measured on the model. `plant` in
  `car-cabin.tsx` sets the feet of the driver and of ARIA on it; the Sit clip alone puts them through the floor.
- **Seat view.** The camera sits at the driver's head bone (`DriverRig.eye`), so the roof, the mirror, the wheel and the
  dashboard are where a driver sees them. The hands hold the wheel through two-bone arm IK and turn with it.
- **One row for every parked car.** `PARKED_IDS` in `porch-cars.tsx` is the visitor's own car and the four of the row.
  The same four batches draw whichever of them is not being driven, so the visitor's car is still drawn, and still
  solid, in its bay after they take another one. A car without a place is hidden, never drawn at the origin.
- **Getting out is never dropped.** A forced `leave()` (quick travel, the tour, the end of a ride) that arrives while
  the body is still getting in waits in `leaveNext` and runs as soon as the visitor is seated. The car does not set off
  by itself during that time either. A ride whose stop is the kerb the car already stands at sends a visitor on foot
  straight to the place instead of seating them for nothing. A ride asked for while the visitor is half-way out waits in
  `rideNext` until they stand on the ground, so the car never leaves empty.
- **The paving faces up.** `forecourtMesh` winds every triangle anticlockwise seen from above. A face seen from behind is
  lit from below: the driveway used to come out nearly black, with notches on its bends. It is one strip now, and
  `tests/cars.spec.ts` checks both.
- **Tests.** `tests/cars.spec.ts` (seat, camera, collisions, parking), `tests/car-route.spec.ts`, `tests/traffic.spec.ts`.

## The hill road and the observatory

`hill-road.ts` lays a switchback road from the ring road to the summit: the centre line (`HILL_ROAD`), its edge posts
(`HILL_ROAD_POSTS`), and the bays at the top (`HILL_BAYS`). `observatory.ts` describes the building: a drum with a door,
a deck with rails and benches, a telescope, and a dome that opens after dark. `hilltop.tsx` draws both
(`HillRoadAndObservatory`); `layout.ts` takes their colliders, and the place “Hilltop observatory” is in the menu.

- **Three ways up.** Drive, walk the trail, or ask for a ride: `rideTo("observatory")` in `car-trip.ts` (the event
  `world:car-ride`) makes the car drive itself. `routeFor` in `car-route.ts` plans the trip with reverse legs
  (`Route.back`): up the road and one arc into a free bay; on the way down the car backs out first. It keeps to 10 m/s
  on the hill.
- **The deck behind the drum.** The outer rail passes 0.64 m from the drum at the north and east, too narrow for a
  body. Two short rails (`DECK_RETURNS`) run from the outer rail to the wall and close that strip at both ends; the
  ground under that corner is 4.3 m below the deck, so the deck was not made wider. `DECK_RAILS` is all seven rails.
- After changing the road, the bays or the building, run `npm run navmesh`, then `tests/hills.spec.ts`,
  `tests/observatory.spec.ts`, `tests/cars.spec.ts` and `tests/car-route.spec.ts`.

## ARIA in the car and under a flying visitor

`aria-ride.ts` makes ARIA a passenger. When the visitor gets into a car she walks to the other door (`ride.out`), gets in
(`ride.door`) and sits where `ride.seat` says, inside the cabin. She leans in corners, looks about, says something at
most once in 12 s, and on the hill road reads the notes of `OBSERVATORY_NOTES` once each (`world.tsx` hands them over
with `setHillNotes`). At the end she gets out after the visitor and guides again. In flight she stays on the ground,
waits while the visitor is high or fast, and turns up out of view near where they come down. `tests/aria-ride.spec.ts`
runs all of it without a browser; a test that swaps in a road of its own must put the real `HILL_ROAD` back.

- **No lag behind the seat.** The car writes `ride.seat` after ARIA's frame has run, so it calls `ride.moved()` and
  `guide.tsx` places her again with a time step of zero. Without it she trailed the seat by a frame, 13 cm at 28 km/h.
- **Her door.** `ride.boarding` tells the car what she is doing. Her door opens only while she stands at it or is half-way
  through, never for the visitor alone, and a car that drives itself waits until she is in. She gives up after `ARRIVE_BY`.
- **Sent away.** With `G` she does not get in, and on her way to the car she stops where she is (`drop()` in
  `aria-ride.ts`). Already in her seat she keeps it, says nothing (`RideIo.quiet`) and gets out when the visitor does.
- **On the tour.** The tour starts by standing her up (`standUp()` in `guide.tsx`): from the seat she gets out beside
  her door (`drop()` again), loses the sitting pose and the lean, and walks.

## Residents and cars

`people-cars.ts` gives every walker a `CarWatch` built from `driveObstacles`: people wait at a kerb for a car that is
coming, cross on the zebra, step out of the way, shout at a near miss (once in 45 s at most), turn to a horn, and look
up and wave at a visitor who flies past. Cars and people use the same circles as the player's collision, so nobody is
driven through. `tests/people-cars.spec.ts` and `tests/people.spec.ts` cover it. One thing is left: a resident on an
outing whose path is blocked by a parked car waits for it.

## Solid and free

Whatever is drawn as a wall, a table, a tree, a car or a post must stop a body exactly where it is drawn, and a door, a
gate, a path, a seat or the water's edge must let one through. Two registries say which is which, and tests hold the
world to them.

| | Outdoors | Indoors |
| --- | --- | --- |
| Registry | `solid-audit.ts` | `solid-audit-indoor.ts` |
| Test | `tests/solid-free.spec.ts` | `tests/solid-free-indoor.spec.ts` |

- `SOLID_SOURCES` lists every kind of solid thing with its drawn outline; `FREE_SOURCES` lists what must stay passable.
  The tests walk a body at every solid from four sides, look for colliders that belong to nothing drawn, compare the
  player's collision with the navigation mesh on a 1.5 m grid, and print the counts by category.
- Furniture colliders are taken from the size of the model (`propFootprint`, `footprintBox` and `SOLID_PROPS` in
  `mansion-derive.ts`), not typed in.
- A new solid thing needs three steps: its collider in `layout.ts` (or a module that `layout.ts` imports), a line in
  the registry, and `npm run navmesh`.
- Leave no gap narrower than a body between two colliders. A body pushed out of one lands in the other and stays: the
  hedge behind the estate fence grows right up to the railings for that reason.
- The round drum on the roof is 36 slices of equal angle, each as wide as the circle at the middle of the slice, so
  the collider is within 0.2 m of the drawn wall all the way round (it was up to 0.7 m outside).
- `tests/solid-free*.spec.ts` check the model. The running build was sampled as well: a body is walked at one thing
  of every category, 47 outdoors and 27 indoors, on the storey the thing stands on. A solid thing must stop it at the
  drawn edge and a free place must let it through to the far end.
- Exceptions are written in the tests with their reasons: ten models whose size is in the file, six L-shaped city
  blocks, the closed glass leaves of the front door (they open as a visitor comes near), the portico columns (0.2 m
  smaller than drawn), the Christmas huts' places (kept out of the mesh all year), and the roof, which has no
  navigation mesh.

## The royal entrance

The piers of the estate gate carry a golden **A** (west) and **R** (east) on dark green panels, 1.3 m tall and 4 m up;
the inner faces are swapped so that both sides read A then R. An emblem with the initials (`GATE_EMBLEM`) and gold leaves sits on the arch over the gate where
the name used to be (`gate.tsx`). `entrance-avenue.ts` holds the planting as data: pleached limes in two rows outside
the gate and two inside, clipped screens between neighbouring stems, and a hedge behind the fence on each side.
`entrance-avenue-view.tsx` draws all of it in three draw calls: the crowns, the stems with their stone rings and iron
grates, and the screens with the hedges. The leaves are one small tiled drawing (`leafTexture`, 1.7 m a tile, laid
flat on each face by `leafUv`) over the vertex colours, with the same drawing as a bump map on desktops, so the limes
do not read as plain green blocks. The stems go to `FIXED_CIRCLES` and the hedges to
`OBSTACLES`; the last 12 m inside the gate, the footpaths through the piers and the walk to the steps stay clear, which
`tests/entrance.spec.ts` checks against the real layout.

## Cats

`PLACED` in `companions.ts` is the list: Pip and Saffron in the entrance hall, the courtyard cat in the Lantern Quarter,
Midnight in the museum grounds and the kitten at the Maker Street café. Midnight and the kitten come from Arvind's own
SnowDesk app (MIT, no third-party parts): `scripts/blender/cats/build_cat.py` turns a copy of the source into one mesh
of about 5,000 triangles with a `Walk` clip of morph targets. Sources, licence and every change are in
`public/models/animals/CREDITS.md`. A cat asks nothing of the draw budget beyond its own one or two draws; add a new one
to `PLACED` and give it a home that the navigation mesh covers. The tail hangs on a damped spring in `beauty-cat-pose.ts`: it
trails behind a turn and swings past before it settles.

## Queue of 25 December 2026

Notes on the seven briefs in `3D-QUEUE.md`, kept here as each one lands.

- **City.** The Lantern Quarter and the glass front of the museum were already built. Sixteen shop signs in the quarter now
  carry Telugu above English; the Telugu wording still needs a check by a native reader.
- **Alive characters.** See “Residents, ARIA and the navigation mesh” above.
- **Cars and the porch.** See “Cars to drive” and “Ambient traffic”. No car drives on the plaza or the forecourt by
  itself; the two box-shaped cars on the road to the gate are gone, and ambient cars are the four Blender models with
  drivers.
- **Free flight and the visitor counter.** See “Flying and walking” and “Visitor counter”.
- **Seat view and Blender.** See “Cars to drive”.
- **Sounds.** See “Sounds”. Levels still need a pass by ear.
- **Skills and libraries.** `INSTALL-LOG.md` lists what is installed and where each library runs.
- **Added to the queue.** The mouse ring, the hill road and observatory with ARIA as a passenger, the solid and free
  audit, the royal entrance and two more cats each have a section above.
