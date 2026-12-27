# Portfolio museum dependency log

## 24 December 2026 · Directory preview

- Retained Next.js 15, React 19, Three.js, React Three Fiber 9 and Drei.
- Declared `detect-gpu` 5.0.70 directly for device classification. This exact
  version already appears under Drei in the lockfile, which records MIT.
  Its default benchmark lookup can require network access. Detection errors
  leave the HTML directory available.
- `npm ci` failed during registry DNS resolution. No successful dependency
  installation or production build was verified. Syntax checks used cached
  TypeScript 5.9.3 outside the repository.
- No reference code, third-party models, paid services, design tools or
  physics dependencies were added in this phase.

## 24 December 2026 · Architectural walkthrough

- No additional runtime packages or model downloads for the building, guide
  or cats. Existing Three.js primitives and bones drive all three.
- Dependencies became available locally. Type checking, lint (six warnings),
  the motion script and the three isolated museum tests completed successfully.
- The production build passed with a temporary offline Google Fonts test
  fixture. The normal font fetch failed. The sandbox denied port 3999, so
  browser smoke tests and live WebGL performance remain unverified.

## 24 December 2026 · Menu, tour framing and visitors

- No packages, models or reference code added. Installed the committed lockfile
  with `npm ci`; the production build and browser tests now run on port 3999.
- Plaza visitors, the third-person avatar and one display case use recoloured
  copies of ARIA's original rig. The Star Wars and Halo models are no longer
  used or listed. Their files and credits were later removed from
  `public/models/world/`.
- References reviewed for layout ideas only: OpenMuseum, Stargazer Islands,
  Walkable City, Curio and Folio 2025 (all MIT), and curate.tours (closed).

## 24 December 2026 · Claude skills for 3D work

- Installed `CloudAI-X/threejs-skills` at commit `9dd1234` (MIT) by copying its
  18 skills into `.claude/skills/`, the manual method in its README. Inspected
  first: markdown only, no scripts, hooks or network commands. Development aid
  only; nothing from it ships with the site.
- Reviewed but did not install `emalorenzo/three-agent-skills` at `f950f95`. Its
  README, package file and skills say MIT, but the repository has no licence file.
- Did not add `ecctrl` or `@react-three/rapier`. Walking, driving and collisions
  use the existing `resolvePosition` layout code.
- Installed `czlonkowski/blender-web-3d-skill` at commit `858762f` (MIT) into
  `.claude/skills/`: instructions, references and Blender scripts only. Its demo
  web viewer was left out. Inspected first; nothing was run.

## 24 December 2026 · Assets for people, mansion and scenery

- People and motion clips from Microsoft Rocketbox (MIT), converted to GLB. The
  licence text and file list are in `public/models/people/`.
- Mansion furniture and textures, plus ground, road and rock textures, from Poly
  Haven (CC0). Lists are in `public/models/mansion/`, `public/textures/mansion/`
  and `public/textures/env/`.
- No npm packages were added. `bvhecctrl`, `ecctrl` and Rapier were considered
  again for the third-person camera; walls and stairs already have simple
  analytic colliders, which cost less than a mesh or physics engine.

## 24 December 2026 · Unbranded car, market hall and deer

- `CarConcept.glb` from KhronosGroup/glTF-Sample-Assets (CC BY 4.0, logos not
  covered and removed), and two deer from OpenGameArt by CDmir (CC0). The Blender
  files were opened with scripts disabled.
- They replace a real sports car and a CC BY-NC rhino. The branded supermarket is
  replaced by a building drawn in code. No npm packages were added.

## 25 December 2026 · Pathfinding, steering and collision libraries

Three npm packages, all MIT, all installed with scripts disabled. The 18 three.js skills, the Blender skill and Blender
itself were already in place and were not installed again.

| Package | Version | Licence | Why | Where it is used |
| --- | --- | --- | --- | --- |
| `yuka` | 0.7.8 | MIT | Game AI: steering, goal-driven brains, vision, memory and a cell partition for neighbours. | `components/world/walker.ts` (every walker is a `Vehicle` with two steering behaviours), `aria-mind.ts` (ARIA follows the visitor), `townsfolk.ts` (twelve residents with `Think`, `Vision`, `MemorySystem`, `EntityManager` and `CellSpacePartitioning`), `people-cats.tsx` (the cats roam). Types in `yuka.d.ts`. |
| `navcat` | 0.5.0 | MIT | A navigation mesh in plain JavaScript, by Isaac Mason. It brings in `math` 0.2.0 (pmndrs, MIT). | `scripts/build-navmesh.mjs` bakes `public/models/world/navmesh-v1.json` (`npm run navmesh`); `components/world/nav.ts` rebuilds it in the browser and answers routes, clear lines and random points. |
| `three-mesh-bvh` | 0.10.1 | MIT | Fast ray and shape tests against meshes. | `tests/camera.spec.ts` checks the camera against the real room geometry. It used to resolve through the copy inside drei and is now declared. At run time `components/world/solid-bvh.ts` builds one tree of the buildings, trees and posts: `fly.ts` pushes the flying camera out of it (`pushOut`), and `traffic-drive.tsx` keeps the car's cameras from looking through a wall (`sightBlock`); `tests/solid-bvh.spec.ts` and `tests/fly.spec.ts` run it. |

- **Why navcat and not recast-navigation-js.** navcat is plain JavaScript, so there is no WebAssembly file to load and
  host, only the functions in use are bundled, and its mesh is ordinary data. The mesh is therefore baked once on the
  developer's machine and shipped as 336 kB of packed integers (about 105 kB compressed), which the browser turns back into
  a mesh in about 23 ms. Only one navigation library is installed.
- **Not installed.** `emalorenzo/three-agent-skills` still has no licence and stays skipped.
- **Check that they are used, not only installed.** `tests/nav.spec.ts`, `tests/townsfolk.spec.ts` and `tests/aria.spec.ts`
  run the real code: routes from the plaza to every place and room, fifteen minutes of town life, ARIA following a walk
  through the house.

## 25 December 2026 · Final list after the queue

Nothing else was installed for the seven briefs, the observatory, the audits, the entrance or the cats.

| What | Version | Licence | Used by |
| --- | --- | --- | --- |
| 18 three.js skills and the `blender-web-3d` skill | as listed on 24 December | see that entry | the work itself: geometry, batching, animation, audio, loaders, performance |
| Blender | the copy at `/opt/homebrew/bin/blender`, headless with `--factory-startup --disable-autoexec` | GPL (a tool, nothing of it ships) | `scripts/blender/cars/` (four cars in three levels of detail), `scripts/blender/cats/` (Midnight and the kitten) |
| `yuka` | 0.7.8 | MIT | `walker.ts`, `townsfolk.ts`: every walker is a steering `Vehicle` |
| `navcat` (with `math` 0.2.0) | 0.5.0 | MIT | `npm run navmesh` bakes `public/models/world/navmesh-v1.json`; `nav.ts` finds the routes of residents, ARIA and the cats |
| `three-mesh-bvh` | 0.10.1 | MIT | `solid-bvh.ts` for flight and the car's cameras, `tests/camera.spec.ts` |

Sounds are synthesised in the browser (`AUDIO-CREDITS.md`); the cars and the two new cats are original work
(`public/models/vehicles/CARS-CREDITS.md`, `public/models/animals/CREDITS.md`). No paid asset, no key and no
non-commercial licence was added.

## 27 December 2026 · Design skills and find-skills

Installed for Claude Code in the global folder `~/.claude/skills/`, not in this repository, with the `skills` command line
tool 1.12.2 (telemetry switched off) from local copies that were read first. Nothing here ships with the site.

| Skill | Source and commit | Licence | Note |
| --- | --- | --- | --- |
| `find-skills` | vercel-labs/skills `cf40f6e` | MIT | Instructions only. It searches the public directory and never installs without a yes. |
| `ui-ux-pro-max` | nextlevelbuilder/ui-ux-pro-max-skill `6232af2` | MIT | Local tables and a Python search. The scripts that are used make no network calls. |
| `impeccable` | pbakaus/impeccable `6e77654` | Apache-2.0 | Its launcher downloads a program (checked by SHA-256) the first time it runs. The program has not been downloaded or run; the written guidance works without it. |
| `design-taste-frontend` | Leonxlnx/taste-skill `033b4aa` | MIT | Installed without its `Stop` hook, which would have run a script at the end of every turn. Updating the skill brings the hook back. 139 MB. |
| `taste-copywriting` | Leonxlnx/taste-skill `033b4aa` | MIT | Instructions only. |

- **Not installed.** `VoltAgent/awesome-design-md` (`990a5dc`, MIT) is a collection of `DESIGN.md` files that describe other
  companies' sites. It has no skill to install; it is a reference to read when a style is wanted.
