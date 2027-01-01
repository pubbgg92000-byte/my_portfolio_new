# Mangalarapu Arvind | Frontend Developer & AI Automation Engineer

This portfolio presents Arvind’s projects, experiments and career in two ways.
The [2D site](http://localhost:3001/) puts the work first: large features, a searchable
index of all projects and a case study for each. The [3D portfolio](http://localhost:3001/3d) lets
visitors explore an island on foot or by car, tour a mansion with ARIA or open a readable directory.

## Run locally

Use Node.js 22 to match CI and npm with the committed lockfile. From the repository root, run

```sh
npm ci
npm run dev -- -p 3001
```

Open [localhost:3001](http://localhost:3001/). The checked-in images, videos and
optimized models are enough to run both experiences. The first compilation may
need network access for the Google fonts configured in [app/layout.tsx](app/layout.tsx).

## Explore the portfolio

| Route | What to try |
| --- | --- |
| `/` | Drive through a small Hyderabad where each project is a hoarding by the road, then search or filter all projects (`/?type=creative&find=three#index` can be shared), play short clips in the creative lab, and see recent GitHub activity. |
| `/projects/[slug]` | Open [Staffly](http://localhost:3001/projects/staffly) for a case study and follow the previous or next project links. |
| `/journey`, `/focus`, `/certifications` | Explore career milestones, current learning and credentials. |
| `/resume`, `/contact` | Preview or download the résumé and send a message. Email delivery needs configuration. |
| `/3d` | Tour the mansion, walk or drive around, jump to a place or inspect individual models. ARIA walks along and says what is near: `G` sends her away or calls her back, and her card has a speaker. Residents of the town greet you; tap one for a name. On a screen with a mouse a ring marks the pointer, which browsers hide while keys are held. Double-click or double-tap the view, or press `W` or `↑` twice, to move forward automatically. Move the mouse or drag on touch to steer. Click, tap or press `Esc` to stop. The world opens in free flight: `F` lands or takes off, `Space` and `Shift` go up and down. `E` gets into a car and out again, `H` sounds the horn, and with “By car” chosen in the places menu (the choice when you are on foot) the car drives you to a far place, ARIA beside you, as far as the hilltop observatory. Sound is off until you turn it on with `N` or with the gear icon (`K`). Sound, movement and camera are at the top. Open More settings for weather, quality and ARIA. The + button opens car, action and photo controls. |
| `/3d?fallback=1` | Open the [HTML directory](http://localhost:3001/3d?fallback=1) without entering the 3D scene. Reduced motion and unavailable WebGL also select this view. |
| `/3d/preview` | Inspect the model collection in development. Add `?m=tree` for a single model. Production returns 404. |

Press **⌘K** on macOS or **Ctrl+K** on Windows and Linux to search pages,
projects, experiments and actions.

## Configuration

Browsing works without secrets. For integrations, copy the settings you need
from [.env.example](.env.example) into an untracked `.env.local` and restart Next.js.

| Variable | Purpose |
| --- | --- |
| `RESEND_API_KEY` | Enables email from the [contact](app/actions/contact.ts) and [guestbook](app/actions/guestbook.ts) forms. Leave unset to test validation without sending email. |
| `CONTACT_FROM_EMAIL`, `CONTACT_TO_EMAIL` | Override the sender and recipient defaults. Use a sender configured for your Resend account. |
| `GITHUB_TOKEN` | Optional server-side token for [GitHub activity](lib/github.ts). Requests use a six-hour revalidation interval. |
| `NEXT_PUBLIC_SITE_URL` | Public origin for metadata, robots and sitemap URLs. Defaults to `https://arvind-dev.in`. |

## Where to make changes

The app uses Next.js 15 App Router, React 19 and strict TypeScript. Styling lives in
[site.css](components/site/site.css) for the 2D pages, [global CSS](app/globals.css) for what every route shares, and the
[world CSS module](components/world/world.module.css). [V4 architecture](docs/architecture-v4.md) explains the 2D site. The 3D route uses Three.js,
React Three Fiber and Drei.

| Change | Start here |
| --- | --- |
| Project or experiment | [Typed content](content/projects/projects.ts) feeds the command palette, 3D directory and exhibits. [The catalog](content/projects/catalog.ts) adds the case study for the 2D site; every project needs an entry in both. |
| Bio, skills, career or contact | [Profile](content/profile.ts) supplies the world and palette. [Site content](content/site.ts) holds the 2D copy, skill layers, journey and certificates. |
| Résumé or media | Replace [the résumé PDF](public/resume.pdf) or add media under `public/images/` and `public/videos/`. Use a new filename for changed images because `/images/*` is cached as immutable for a year. |
| Home page drive | Stops and road are in [route.ts](components/site/drive/route.ts), the words in `hoardings` of [site.ts](content/site.ts); see [V4 architecture](docs/architecture-v4.md). |
| Stickman on the 2D pages | Body, page reading and behaviours are in [buddy](components/site/buddy); see [the stickman guide](docs/stickman.md). |
| 3D world on the homepage | Not linked in V4 until approved. `linkWorld` in [site content](content/site.ts) shows one quiet link in the creative lab. |
| Homepage and navigation | [Homepage](app/page.tsx), [header](components/site/site-header.tsx), [styles](components/site/site.css) and [palette items](components/command/palette-items.ts). |
| Mansion, controls or models | See the [3D implementation and roadmap](3D_PORTFOLIO_PLAN.md) for exhibit placement, asset credits and testing. |

When adding a project, choose a unique slug and include descriptive image alt text.
Check pagination, filter counts and the 3D layout. The mansion and Project Avenue
currently have seven slots each. See [AGENTS.md](AGENTS.md) for the related checks.

## Verify changes

Run the production build before the browser tests. Playwright starts the built
app on port 3999 and runs desktop and Pixel 7 profiles. Local tests use installed
Google Chrome. [CI](.github/workflows/ci.yml) installs Chromium. Its machines
have no graphics card, so the home page is tested there without the drive and
the tests of the drive are skipped. Run those locally.

```sh
npm run typecheck
npm run lint
npm run build
npm test
```

For Lighthouse, start the built app with `npm run start -- -p 3999` in one
terminal, then run `LH_RUNS=2 npm run lighthouse` in another. The [audit script](scripts/lighthouse-check.mjs)
checks `/`, `/projects/staffly` and `/contact`. It requires at least 80 for performance
and 100 for accessibility, best practices and SEO, taking the best score per
category across attempts. These audits do not measure WebGL performance.

After moving a wall, a stair or anything else that blocks the way in the 3D world, run `npm run navmesh`.
It bakes the mesh that people walk on; [a test](tests/nav.spec.ts) fails when the file is out of date.
