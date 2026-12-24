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
