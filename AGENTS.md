# Working on Arvind’s portfolio

These instructions apply across this repository. Start with the [README](README.md)
for local setup. For changes under `/3d`, read the [world guide](3D_PORTFOLIO_PLAN.md).
Check the working tree before editing and preserve unrelated changes.

## Keep both experiences usable

- Keep `/` usable on its own. Scope world-specific changes to `app/3d/`,
  `components/studio/studio-shell.tsx` and `components/world/`. Keep Three.js
  behind the dynamic client boundary in `StudioShell`.
- Preserve the directory at `/3d?fallback=1`, reduced-motion behavior and the
  WebGL fallback. Keep project, résumé, contact and classic-site links accessible
  without walking through the world.
- Preserve keyboard navigation, visible focus, descriptive alt text, touch
  controls and the command palette. Verify desktop and mobile layouts for UI work.
- Use the existing Next.js App Router and strict TypeScript conventions. Use
  `@/` for imports from the project root. Keep server logic on the server and
  add `"use client"` where browser APIs, hooks or interactions require it.
- Use `components/site/site.css` (scoped to `.site`) for the 2D pages, `components/world/world.module.css`
  for world UI, and `app/globals.css` only for what every route shares. Reuse existing typography, variables and breakpoints. Tailwind
  appears in portfolio content but is not configured for this application.

## Edit content at its source

| Change | Check together |
| --- | --- |
| Projects and experiments | Edit `content/projects/projects.ts` and `content/projects/catalog.ts` together: the first is shared with the 3D world, the second holds the case study. Keep slugs unique and stable. Every project has a page at `/projects/<slug>` and a sitemap entry. Hang each experiment in a room with `tryout()` in `mansion-rooms.ts`; pictures are 16:9 in `public/images/experiments/`. State the kind of each picture (`real-screenshot`, `design-frame` or `cover`) and never show customer data. |
| Profile, skills and journey | Start with `content/profile.ts` (3D world, palette) and `content/site.ts` (2D pages). Keep personal claims and dates grounded in supplied content. |
| Navigation and routes | Check `components/site/site-header.tsx`, `components/command/palette-items.ts`, `components/site/site-footer.tsx`, `app/sitemap.ts` and page metadata. Preserve existing deep links and home scroll restoration. |
| Contact and GitHub | Check `app/actions/contact.ts` and `lib/github.ts`. Keep validation, the honeypot and error handling. Use `.env.local` for private settings. Never put secrets in client code, public assets or demo credentials. |
| Images and résumé | Check `public/resume.pdf` and its links. Use versioned filenames for changed images under `public/images/` because of immutable caching in `next.config.ts`. The same goes for every `-vN` model, texture and video: a changed file needs a new number. JSON is exempt. The home page drive keeps its words in `hoardings` (`content/site.ts`) in the order of `STOPS` (`components/site/drive/route.ts`); its signs and stills come from `scripts/drive-signs.mjs` and `scripts/drive-stills.mjs`. |

### When project order or counts change

1. Review `hoardings` in `content/site.ts`, `STOPS` in `components/site/drive/route.ts` and the counts in `tests/site.spec.ts`: four professional, eight
   independent and three creative projects, 15 in all. Change expectations only when the intended content changes.
2. Review `PROJECT_SLOTS` (seven, one per project) and `SHOPS` (eight, one per
   experiment) in `components/world/layout.ts`, both in array order, and the
   `exhibits` in `components/world/mansion-rooms.ts`, which name projects and
   experiments by slug. The directory sorts by `studio.order`.
3. Check the detail targets in `tour.ts`. Keep the five skill pillars and four
   journey stops aligned with the corresponding profile arrays.
4. Check `/`, the affected case study, the directory and the actual exhibits.
   Adding a record alone does not create another physical display.

## Work on the 3D world

- Add rooms, doors and exhibits in `components/world/mansion-rooms.ts`; its
  header explains how. Run `tests/museum.spec.ts` after layout edits.
  `architecture.ts` belongs to the lightweight walk at `/3d/walk`.
- People are human. Do not add robots or film and game characters.
- People walk on a baked navigation mesh. After changing `layout.ts`, a collider, a stair or a room, run
  `npm run navmesh` and commit `public/models/world/navmesh-v1.json`; `tests/nav.spec.ts` fails when it is stale.
  New walkers extend `Walker` in `components/world/walker.ts`.
- Whatever is drawn as solid must stop a body where it is drawn, and doors, gates, paths and seats must stay free. A new
  solid thing needs its collider, a line in `components/world/solid-audit.ts` (outdoors) or `solid-audit-indoor.ts`, and
  a fresh navmesh; `tests/solid-free.spec.ts` and `tests/solid-free-indoor.spec.ts` fail otherwise.
- Optional people ask `take()` in `components/world/draw-budget.ts` before they are drawn. Count anything new that is
  always drawn near them with `count()`, or the budget takes it for part of the place.
- Read `playerState` for the visitor's position. The camera is several metres
  behind in third person and follows the car while driving.
- Stay within the draw budget in the world guide, and support the low tier.
- Keep positions, ground heights, collisions and quick-travel points in
  `components/world/layout.ts`. When moving an exhibit, check its proximity
  prompt, click target, camera view and ARIA route together.
- Use the existing `WorldPanel` types and HTML detail panels. Preserve the
  input reset and render pause when a panel opens or the tab becomes hidden.
  Clean up listeners, timers, animation work and owned GPU resources.
- Keep the staged loading, proximity checks and adaptive pixel ratio. Inspect
  individual models in development with `/3d/preview?m=tree`.
- Keep raw GLBs in ignored `assets-src/models/`. Rebuild only affected models
  using the [asset workflow](3D_PORTFOLIO_PLAN.md#models-textures-and-attribution).
  Keep `MODEL_URLS`, optimized files, `credits.json` and `CREDITS.md` consistent.
  Preserve creator, source and license information for models and textures.

## Verify before handing off

Use npm and the committed lockfile. CI uses Node.js 22. Run `npm ci` when
dependencies need to be installed. Choose checks that cover the change.

| Scope | Verification |
| --- | --- |
| Documentation only | Verify local links, paths, commands and claims against the repository. Run `git diff --check` and inspect new files as well as tracked changes. |
| Application code | Run `npm run typecheck`, `npm run lint`, `npm run build` and then `npm test`. Playwright uses a production server on port 3999 and installed Chrome locally. If another session holds that port, set `PORT`. |
| World movement or rigs | Run `node --experimental-strip-types scripts/check-world-motion.mjs`. Test the affected interaction in WebGL and check `/3d?fallback=1` separately. Playwright only covers the directory for this route. |
| Loading or performance | With the built app running on port 3999, run `LH_RUNS=2 npm run lighthouse`. Check WebGL performance separately for world changes. |

Report what changed, what passed and any checks you could not run. Keep
documentation in sync when changing routes, commands, controls or asset handling.
