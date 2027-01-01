# Home page plan: the drive

The V4 home page explained the work well but looked quiet. This plan replaces its first half with a place.

## Idea

The visitor scrolls and a car drives through Hyderabad: over a lit cable bridge at blue hour, along a wet street at
night, out to open rock at sunrise. Each project is a hoarding beside the road, showing its real screenshots. The page
then continues in daylight with the full project list, the lab, the story and contact.

"Engineering in motion" stays as the headline. Now the page shows it.

## What was studied, and what was taken from it

All opened on 1 January 2027. Ideas only: no code, models, text or layouts were copied.

| Reference | What makes it work | Used here as |
| --- | --- | --- |
| Bruno Simon | The car is the cursor. You understand it in a second. | Scroll drives a car |
| Ocean Drive | One light, one horizon, one title | Time of day carries the whole page |
| Repolis | A guide takes you to each project | "Drive me through" plays the route by itself |
| Coastline | Street level, wet light, big plain title | Camera height, street, title over the scene |
| Courier City | Indian streets with their own script | Telugu and English shop signs |
| Lenis, GSAP | Weight in the scroll | The car has its own easing; the page keeps native scrolling |
| React Bits, Magic UI, Motion Primitives | One strong moving part per view | One: the drive |
| Navbar Gallery | Bars that sit inside the picture | Header lies on the scene, turns to paper in daylight |
| CTA Gallery, Supahero | One clear action in the first view | One main button |
| footer.design | The last screen is worth reaching | Full-width closing name |
| Spline, Unicorn Studio, Rive, Framer | Good for people who do not write the scene | Not used: paid plans or watermarks, and the scene is code here |
| Scrolltide | Scroll as the storyteller | Stops with a hold, not constant motion |

## Second pass: clearer, lighter, a story

The first version showed the work but not the person, and its words lay on dark pictures. Now the road is the story, in order,
and only with facts that are already in `content/`.

| Chapter | Stops | Light |
| --- | --- | --- |
| Beginnings | Bridge: name and headline. Pylon: mechanical engineering, 2017–2021. Kirana shop: the grocery years, 2020–2023 | Dusk |
| Learning | Overhead sign: the web, from early 2024, and the five skills | Blue hour |
| With teams | Four hoardings: Meals SDK, Apex Admin Panels, Apex Design System, Mivi | Evening |
| My own products | Three hoardings: Staffly, StudioFlow, Interview Coach | Morning |
| Today | Open road: whole products, then the project list | Day |

- Words sit on paper cards, never straight on the picture. One idea per card. A project says the problem and then what I did.
- The bar at the bottom names chapter and stop.
- **Entry.** High over the lake, then down behind the car as it drives in. Four seconds, on the first visit of a browser session. Words and buttons are there from the start, and scrolling hurries it along. The still picture before it is its first frame.
- **Shots.** Each leg between two stops has its own camera: chase, low, left, right or drone, never the same twice in a row. `LEGS` in `route.ts` lists them.
- **Chapters.** A new chapter shows its name large over the moving city. The road signs therefore name places (HITEC City, Gachibowli), not chapters.
- **Drive me through.** About two minutes for the whole route: some eight seconds at a hoarding, longer where it turns to several pictures.
- **Cuts.** A jump to a far stop is covered by a wipe. Opening a case study flies into the hoarding first.
- **Hand-over.** The daylight page slides over the road as a sheet.
- Full skill descriptions moved to `/resume`. The home page keeps the words of the sign and the tools.
- The smaller pages open with a view of the same city, so they belong together.
- No client quotes: there are none on record, and none are made up.

## Third pass: the project list, and what three testers found

A phone user, a first-time visitor and a bug reviewer (agents in real Chrome) tested the page on 1 January 2027.

- **Project list.** It was fifteen long rows. Now the names stand beside one hoarding that shows the project that is pointed
  at or focused, in the groups of the drive: With teams, My own products, Creative pieces. On a phone they are cards.
- Picture bars answer a tap anywhere on them. Cards fade before they touch the header or the route bar, and fit low windows.
- "Drive me through" starts again at the end. Forward opens a case study at its top. Turning motion off keeps the stop.
- A visit no longer stays in memory: three.js held every old renderer through a table that all renderers share.

## Rules it has to keep

- Every word and link is ordinary HTML. The scene is decoration and is hidden from screen readers.
- Reduced motion, no WebGL, no script or data saver: the same stops as a normal page with pictures.
- The scene loads after the page. Slow devices get fewer pixels, then no reflections, then the plain page.
- `/3d` is not edited and not linked. The link waits for approval (`linkWorld` in `content/site.ts`).
- No new dependency, no paid service, no new download.
