# UI/UX Portfolio Prompt — from Arvind's saved Instagram "ai" collection

> Built 24 Dec 2026 from @trendyarvind's saved **"ai"** collection.
> Live check 24 Dec 2026: **51 items — same as 18 Dec evening, no new items since.**
> Newest items were still scanned: that surfaced UI/UX items not in the earlier
> extractions (@mohit.fx Top 10 Claude design skills, @creative_vaani design team,
> @sou.design interactive 404). Those are included and marked 🆕.
> Links were verified in the 16–18 Dec extractions or re-verified 24 Dec 2026.
> ⚠️ = ambiguous / gated / paid — **excluded from the install list, do not guess a URL.**
> No comments or DMs were sent to get gated links.

---

## 📋 COPY-PASTE PROMPT — give this to ChatGPT / Claude / Codex

```text
You are building / redesigning my personal portfolio website. Work in my existing
portfolio repo. Do NOT start coding blindly — follow these steps in order.

STEP 1 — INSPECT FIRST
- Inspect the repo: framework, package manager, existing components, styling
  system, fonts, assets, and any DESIGN.md / AGENTS.md / CLAUDE.md already present.
- Tell me in one short summary what stack you found and what you plan to change.
- Ask me for anything you cannot find: my name/role, projects, photos, resume,
  social links, and 2–3 portfolio sites whose look I like. Do not invent projects,
  testimonials, clients, or metrics.

STEP 2 — INSTALL ONLY THE MUST-HAVES (design skills for you, the agent)
Install these agent skills first, reading each repo's README before running
anything. Verify the repo owner matches exactly; if an install command fails,
stop and show me the error instead of trying random alternatives.

1. UI/UX Pro Max — https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
   Claude Code: /plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill
                /plugin install ui-ux-pro-max@ui-ux-pro-max-skill
   Or: npx skills add nextlevelbuilder/ui-ux-pro-max-skill --skill ui-ux-pro-max
2. Taste Skill — https://github.com/Leonxlnx/taste-skill
   npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"
   (needs Node 22+ and Chrome/Chromium for its browser check)
3. Impeccable — https://github.com/pbakaus/impeccable
   npx impeccable install   (then run its init/audit commands per its README;
   check its telemetry/hook settings and tell me how to turn tracking off)
4. awesome-design-md — https://github.com/VoltAgent/awesome-design-md
   Pick ONE DESIGN.md whose style fits my portfolio, copy it into the repo as
   DESIGN.md, and adapt its tokens to my brand — do not copy another company's
   branding, logos, or copy.

Do NOT install every skill/library in my full list. After the must-haves, propose
at most 3 "Should" items with a one-line reason each, and wait for my yes.
Never install paid/Pro items (Planes, Arc UI Pro, paid Framer templates) or
anything with an unverified link without asking me first. Check the licence of
everything you add and tell me if it is not MIT/Apache/free for commercial use.

STEP 3 — DESIGN SYSTEM BEFORE PAGES
- Create/refresh DESIGN.md: colour tokens (light + dark), type scale, spacing,
  radius, shadows, motion durations/easing, breakpoints.
- Use UI/UX Pro Max for palette/font pairing/UX rules, Taste Skill for art
  direction (no generic purple-gradient "AI look", no default Inter-everywhere),
  and Impeccable to critique/polish/audit each section before calling it done.
- One accent colour family, consistent edges/alignment, real photos of me/my
  work where I provide them; licensed stand-ins only where I have none, flagged.

STEP 4 — BUILD THE PORTFOLIO SECTIONS
Hero (name, role, one-line value, CTA, photo) · About · Selected projects
(card: problem, role, stack, outcome, link) · Skills/tools · Experience or
services · Testimonials only if I supply real ones · Contact + socials ·
Footer. Add a custom 404 page. Keep copy short, human, and in my voice —
no "Supercharge your workflow"-style AI filler.

STEP 5 — MOTION, ONLY WHERE IT EARNS ITS PLACE
- Prefer Motion (https://motion.dev/) for React UI animation and/or GSAP
  (https://gsap.com/) for scroll scenes; Lenis (https://www.lenis.dev) only if
  smooth scrolling fits the design. Check each library's current docs/licence
  before installing; install with the project's package manager, e.g.
  npm install motion gsap lenis  (only the ones you actually use).
- Every animation must respect prefers-reduced-motion. No animation that
  blocks reading, delays content, or hurts mobile performance.
- Three.js / WebGL / 3D only if I approve a specific hero or 404 concept —
  lazy-load it and provide a static fallback.

STEP 6 — QUALITY GATES (all must pass before you say "done")
- Responsive: looks right at 360px, 768px, 1280px and wide desktop; no
  horizontal scroll; tap targets ≥ 44px.
- Accessibility: semantic HTML, keyboard navigation with visible focus,
  alt text, colour contrast WCAG AA, form labels, reduced-motion support.
- Performance: optimised/responsive images, lazy-load below the fold,
  no layout shift (CLS), bundle check — remove unused libraries you added.
- SEO/meta: title, description, Open Graph image, favicon, sitemap basics.
- Run the project's lint/build/tests, fix errors, then screenshot the result
  (desktop + mobile) and critique it with Impeccable before showing me.
- Show me a preview/diff summary and wait for my approval before deploying,
  posting, or pushing to a public branch.

RULES
- Do not install everything blindly; fewer, well-used tools beat 20 unused ones.
- Ask before paid items, API keys, or anything that sends my data to a service.
- Verify licences; flag anything non-free or unclear.
- If a link/tool from my list is dead, renamed, or gated, tell me — never
  substitute a guessed URL or a same-name repo.
- Keep a short INSTALL-LOG.md in the repo: what you installed, version/source,
  licence, and why.
```

---

## 1. 🎨 Design skills for Claude / coding agents

| Priority | Item | What it does | Install |
|---|---|---|---|
| **Must** | [UI/UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | Design intelligence: styles, colour palettes, font pairings, UX guidelines per product type | `/plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill` then `/plugin install ui-ux-pro-max@ui-ux-pro-max-skill`, or `npx skills add nextlevelbuilder/ui-ux-pro-max-skill --skill ui-ux-pro-max` |
| **Must** | [Taste Skill](https://github.com/Leonxlnx/taste-skill) | Anti-generic art direction: layout, type, motion dials, browser-checked finish. ⚠️ Earlier extraction listed `senlindesign/taste-skill` (design-DNA extractor); the widely-verified design-taste repo is Leonxlnx — confirm which one you meant before installing both | `npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"` (Node 22+ + Chrome) |
| **Must** | [Impeccable](https://github.com/pbakaus/impeccable) | Design vocabulary for agents — polish, critique, audit, bolder/quieter; AI-slop detector | `npx impeccable install` (check hook/telemetry settings in README) |
| Should | [Hallmark](https://github.com/Nutlope/hallmark) | Design skill that refuses to look AI-generated; themed landing/marketing pages (by Together AI) | `npx skills add nutlope/hallmark -g` |
| Should | [Emil Kowalski skills](https://github.com/emilkowalski/skills) | Motion/interaction craft skills for designers + engineers | Check README |
| Should | [Unslop](https://github.com/heydamir/unslop) | Turns AI-looking vibe-coded UI into a designed interface | Check README |
| Should | [AI Design Skills — landing-page-design](https://github.com/elayadesign/ai-design-skills/blob/main/skills/landing-page-design/SKILL.md) | Landing-page design skill | Check README |
| Optional | 🆕 [Open Design](https://github.com/nexu-io/open-design) | Local-first design workspace; agent makes prototypes/decks/pages in your brand style; large skills library | Check README (app, not just a skill) |
| Optional | 🆕 [Huashu Design](https://github.com/alchaincyf/huashu-design) | HTML-native design skill: web/app prototypes, animation, infographics (Chinese/English) | `npx skills add alchaincyf/huashu-design` |
| Optional | 🆕 [Stitch Skills](https://github.com/google-labs-code/stitch-skills) | Google's agent skills for Stitch: generate/edit screens, extract DESIGN.md, manage design system | Check README (needs Stitch/MCP setup) |
| Optional | 🆕 [MengTo Skills](https://github.com/MengTo/Skills) | Large library of design/motion playbooks for Codex/Claude/Cursor | `npx skills add MengTo/Skills` — pick individual skills, don't load all |
| Optional | 🆕 [Logo Design Skill](https://github.com/kaankiziltug/logo-design-skill) | Identity/logo design process, SVG craft, 1,400+ logo reference library (reference logos are trademarks — study only) | `/plugin marketplace add kaankiziltug/logo-design-skill` then `/plugin install logo-design@logo-design-skill` |
| Optional | [Diagram Design](https://github.com/cathrynlavery/diagram-design) | Diagrams as HTML + SVG (case-study/architecture visuals) | Check README |
| Optional | [Humanizer](https://github.com/blader/humanizer) | Makes AI-written portfolio copy sound human | Check README |

## 2. 🧩 React UI libraries / components

| Priority | Item | What it does | Install |
|---|---|---|---|
| Should | [Componentry](https://componentry.dev/docs) | Liquid-glass carousels, particle typography, cinematic scroll/WebGL effects | Check docs (copy-in components) |
| Should | [Arc UI](https://uiarc.dev/docs/introduction) | Dashboard/product blocks installed as editable source. Free MIT core + ⚠️ paid Pro | Check docs; free core only unless you approve Pro |
| Should | [CanvasUI](https://canvasui.dev/docs/components/wireframe-object) · [GitHub](https://github.com/DavidHDev/canvas-ui) | Canvas/WebGL UI components | Check docs/README |
| Optional | [Space UI](https://www.spaceui.one/components) | Shaders, gooey/liquid sliders, motion-heavy interactions | Check docs |
| Optional | [Skecher UI](https://skecher-ui.com/docs) | Morphing navigation, AI chat UI, motion-first components | Check docs |
| Optional | [KAGE](https://github.com/MengTo/kage) · [live](https://mengto.github.io/kage/) | MengTo component/design experiment. ⚠️ Separate 3D component library in that reel was never identified | Check README |
| Optional | [Cumulo / Starloom file-upload UI](https://starloom-in.netlify.app/resources/file-upload-web) | File-upload UI resource | Reference/copy per site terms |
| ⚠️ Paid | [Planes](https://useplanes.com/) | Editable React components for agents, MCP + llms.txt. **Mostly paid/Pro** — excluded from install list | Ask before buying |

## 3. 🎬 Animation / motion

| Priority | Item | What it does | Install |
|---|---|---|---|
| **Must** (pick 1–2) | [Motion](https://motion.dev/) | React animation (successor to Framer Motion) | `npm install motion` — verify current package name in docs |
| **Must** (pick 1–2) | [GSAP](https://gsap.com/) | ScrollTrigger/scroll scenes, timelines | `npm install gsap` — check licence for your use |
| Should | [Lenis](https://www.lenis.dev) | Smooth scrolling | `npm install lenis` |
| Optional | [Smooothy](https://github.com/vallafederico/smooothy) | Smooth-scroll/slider experiment (reel caption/narration differed — Lenis also linked) | Check README |
| Optional | [Anime.js](https://animejs.com/) | Lightweight JS animation | Check docs |
| Optional | [Scrolltide](https://www.scrolltide.co/) | Copy a complete website prompt into Claude Code/Cursor/ChatGPT. ⚠️ The 5 specific reel prompts are comment-gated (**PROMPTS**) | Use site prompts; gated ones not obtained |
| ⚠️ | **3 unnamed animation libraries** | Mentioned in a reel, never named | Not found — no link guessed |

## 4. 🧊 3D / interactive

| Priority | Item | What it does | Install |
|---|---|---|---|
| Should (only with a concept) | [Three.js](https://threejs.org/) | WebGL 3D in the browser | `npm install three` |
| Optional | 🆕 [Lost at Sea (TideLab 404)](https://github.com/souranyp-stack/lost-at-sea) | Interactive underwater 404: React + three.js + Rapier water physics, shake interaction; prompts file in repo. Great 404 reference — adapt, don't clone branding | Clone, `npm install`, `npm run dev` (per README); check licence before reuse |
| Optional | [Unicorn Studio](https://www.unicorn.studio/) | No-code WebGL/shader effects for sites | ⚠️ Check pricing/licence before embedding |
| Optional | [Juice-1](https://tryjuice.ai) | Design-taste AI model | ⚠️ Check pricing/terms |

## 5. 📐 Design systems / tokens / DESIGN.md

| Priority | Item | What it does | Install |
|---|---|---|---|
| **Must** | [awesome-design-md](https://github.com/VoltAgent/awesome-design-md) | DESIGN.md files from real websites; copy one into your project so the agent stops making generic AI-look sites | Clone/copy one file, adapt tokens; don't copy branding |
| Should | [Refero Styles](https://styles.refero.design/) | Design-style references/tokens (reel said "Refro"; likely this) | Browse/reference |
| Should | UI/UX Pro Max (above) | Generates palette/type/UX rules per project | See §1 |
| Optional | 🆕 Stitch `extract-design-md` (in [Stitch Skills](https://github.com/google-labs-code/stitch-skills)) | Reads frontend/Tailwind config, writes a DESIGN.md | Check README |

## 6. 🖼️ Icons / assets

| Priority | Item | What it does | Install |
|---|---|---|---|
| Optional | [3D Icons](https://3dicons.co/about) | 3D icon assets | ⚠️ Check licence per pack before commercial use |

## 7. 💡 Inspiration / reference galleries

| Priority | Item | What it does |
|---|---|---|
| Should | [Navbar Gallery](https://www.navbar.gallery/) | Navbar inspiration |
| Should | [Footer.design](https://www.footer.design/) | Footer inspiration |
| Should | [CTA Gallery](https://www.cta.gallery/) | Call-to-action inspiration |
| Optional | [Supahero](https://www.supahero.io/) | Hero-section inspiration |
| Optional | [Refero Styles](https://styles.refero.design/) | Full style references |

## 8. 🗂️ Portfolio templates / starting points

| Priority | Item | What it does | Notes |
|---|---|---|---|
| Optional | [Framer Marketplace](https://www.framer.com/marketplace/templates/) | Portfolio/site templates | ⚠️ Many paid; check licence, ask before buying |
| Optional | [Scrolltide](https://www.scrolltide.co/) | Paste-ready full-site prompts | ⚠️ Reel's 5 prompts comment-gated |
| Optional | 🆕 [Lost at Sea](https://github.com/souranyp-stack/lost-at-sea) | Standout 404 page reference | Adapt concept; check licence |
| ⚠️ Gated | **Cinematic portfolio source** | Unnamed, comment-gated in reel | Not obtained — no link guessed |
| ⚠️ Gated | **2027 dashboard template** | Unnamed, comment-gated in reel | Not obtained — no link guessed |
| ⚠️ Unverified | **Moonlit.chat** | AI builder shown in reel; no verified official URL | Do not treat moonlit.chat as confirmed |

---

## ⚠️ Paid / gated / unverified — excluded from install list

- **Planes** — mostly paid/Pro components.
- **Arc UI Pro**, **paid Framer templates**, **Unicorn Studio / Juice-1** — check pricing first.
- **Scrolltide's 5 reel prompts** (keyword PROMPTS), **cinematic portfolio source**,
  **2027 dashboard template** — comment-gated/unnamed, not obtained.
- **Moonlit.chat**, **3 unnamed animation libraries**, **KAGE reel's 3D library** — unverified.
- Reel star counts (e.g. @mohit.fx leaderboard) and on-screen repo slugs were
  **not trusted** — several slugs in that reel don't match the real repos above.
  Always install from the verified owner/repo links in this file.

## Sources

- Extractions: `instagram-ai-tools-and-repos-with-links.md` (16 Dec),
  `instagram-ai-new-videos-2026-12-17.md`, `instagram-ai-new-videos-2026-12-18.md`
- Live recheck 24 Dec 2026: "ai" = 51 items (unchanged); newest scanned —
  @mohit.fx https://www.instagram.com/reel/DhDcCz0TKR7/ ·
  @creative_vaani https://www.instagram.com/reel/DhDgEj6zEX0/ ·
  @sou.design https://www.instagram.com/reel/DgsJZzqsIVx/
# 3D Museum Portfolio — References for Arvind

> Built 24 Dec 2026. Vision: small island → roads → big white house/museum →
> enter → walk rooms, each room = a work category, works/videos on walls/screens.
> Links verified 24 Dec 2026 by opening/searching live sites, GitHub repos and
> official docs. Canvas-only sites returning HTTP 200 are marked 200/canvas —
> page responds, WebGL not visually inspected. Never guess a URL; if a link
> dies, tell Arvind, do not substitute.
> Companion file: `ui-ux-portfolio-prompt.md` (Instagram-saved UI/UX skills).

## 📋 COPY-PASTE PROMPT — give this to ChatGPT / Claude / Codex

```text
You are building my portfolio as a walkable 3D museum. Inspect my existing
portfolio repo first (framework, package manager, assets, DESIGN.md) and tell
me the stack + plan in one short summary before coding. Ask me for my real
projects, videos, photos, resume and socials — never invent projects/metrics.

CONCEPT (do not change without asking)
A small island. Arrival dock -> a road with signposts -> a big white house
that is a museum -> lobby/rotunda -> one room per work category (e.g. AI
tools, Reels/videos, Web/UI, Apps, About/Contact). Works hang as framed
pictures; videos play on wall screens. Small delightful details: trees,
lamps, benches, rope barriers, wall labels, a cat if it fits.

REFERENCE SITES — study these, steal patterns, do NOT copy closed-source
assets/branding. Keep MIT notices where you reuse MIT code.
- Island/world/quality tiers: https://bruno-simon.com (repo:
  https://github.com/brunosimon/folio-2025, MIT)
- Museum interior, JSON exhibits, guided tour: https://open-museum-tau.vercel.app
  (repo: https://github.com/zDarius21/OpenMuseum, MIT)
- Rotunda + galleries + archive index: https://blackman99.github.io/curio/
  (repo: https://github.com/Blackman99/curio, MIT)
- R3F island shell: https://threejs.ryhox.dev/
  (repo: https://github.com/ryhox/stargazer-islands, MIT)
- Roads/signposts/compass/phone joystick/2D directory fallback:
  https://thebaileyperspective.com/walkable-portfolio/demo/
  (repo: https://github.com/freak419/walkable-city-street, MIT code)
- Inspiration only (closed/no licence — look, don't fork):
  https://curate.tours/ , https://jesse-zhou.com/ ,
  https://my-room-in-3d.vercel.app

STACK (install only these first, verify versions/peer deps together)
npm install three @types/three @react-three/fiber @react-three/drei
npm install @react-three/rapier ecctrl
# later, only if needed: @react-three/postprocessing, gsap, motion, lenis
- R3F v9 pairs React 19; v8 pairs React 18. Rapier v2 = R3F v9, v1 = React 18.
  Check ecctrl/drei peer versions before pinning. Plain Vite is fine; use
  Next.js only if I need DOM pages/SEO routes (starter:
  https://github.com/pmndrs/react-three-next, MIT).
- Design skills from my saved list (see ui-ux-portfolio-prompt.md): UI/UX Pro
  Max, Taste Skill (Leonxlnx/taste-skill), Impeccable, awesome-design-md.
  Install must-haves only; propose at most 3 extras and wait for my yes.
  Ask before anything paid. Check every licence; keep INSTALL-LOG.md.

BUILD ORDER (show me a preview after each phase, wait for approval)
1. 2D fallback FIRST: full DOM portfolio (same projects/links/contact),
   semantic, keyboard accessible. This is the Canvas fallback, the no-WebGL /
   low-GPU / reduced-motion route, and the SEO text. Never make 3D the only
   way to reach my work.
2. Blockout: island terrain, water, road, white house exterior, lobby +
   rooms as simple boxes, doorways, stairs/ramps. Grey-box walkthrough.
3. Movement, three modes:
   a) Guided tour (DEFAULT, mobile-friendly): camera stops dock -> road ->
      house -> lobby -> each room -> each exhibit; Next/Back, progress,
      DOM hotspot list in tab order.
   b) Free walk (desktop): WASD + pointer-lock look (drei PointerLockControls
      + KeyboardControls), ecctrl + Rapier colliders for walls/plinths,
      press-E / click exhibit to focus. Touch joystick on mobile.
   c) Click-to-go: click floor/signpost/exhibit, camera glides there.
4. Exhibits from ONE data file (JSON/TS): id, room, title, year, role, stack,
   description, image, video, link. Render frames + labels + spotlights from
   data so adding work never means rebuilding rooms. Overflow goes to an
   archive/index room or list (Curio pattern).
5. Video screens: drei useVideoTexture, ONE playing at a time, 480-720p,
   muted, loop, playsInline, poster first, pause off-screen, dispose on
   unmount. Click a screen -> open the real video/project page (DOM overlay).
6. Dressing: ONE visual language only — stylised low-poly (Kenney CC0:
   https://kenney.nl/assets/nature-kit , /city-kit-roads, /city-kit-suburban,
   /furniture-kit) OR realistic PBR (Poly Haven CC0 https://polyhaven.com ,
   ambientCG CC0 https://docs.ambientcg.com/license/). Do not mix both.
   HDRI/textures 1K-2K max. Procedural frames are lighter than scanned ones.
   Sketchfab only per-model CC0/CC-BY with credit saved; avoid NC/ND/SA.
7. Polish last: baked lighting or few real lights, drei Environment,
   MeshReflectorMaterial floor sparingly, subtle bloom/vignette via
   @react-three/postprocessing only if fps allows. Themed loader
   ("Opening the museum...") with real progress (drei useProgress) and a
   "View 2D version" escape hatch.

PERFORMANCE BUDGET (hard gates)
- detect-gpu tier 0 / no WebGL / prefers-reduced-motion -> 2D site.
  Tier 1: DPR 1, no shadows/postprocessing, poster frames only.
  Tier 2: DPR <=1.5, simple/baked shadows, one video. Tier 3: DPR <=2.
- drei PerformanceMonitor owns DPR (2 -> 1.5 -> 1, then disable shadows/post/
  video; flipflops=3, onFallback locks low). Do not also let AdaptiveDpr
  fight it. Cap dpr [1,1.5] mobile, [1,2] desktop.
- Instance trees/lamps/fence/road pieces; merge static house geometry;
  aim for a few hundred draw calls max; LOD/distance-cull (drei Detailed).
- Compress every GLB: gltfjsx --transform --types and/or glTF-Transform
  Draco/meshopt + texture resize/KTX2/WebP. Lazy-load rooms/videos on
  approach; preload only dock/road/house exterior.
- Test: 360px phone, mid Android, desktop; 60fps target desktop, >=30 mobile;
  no layout shift in DOM UI; lint/build pass; screenshots desktop+mobile.

ACCESSIBILITY
- Every exhibit also a real DOM link/button; visible focus; aria-label on
  canvas region; pause/stop motion control; reduced-motion = jump cuts or 2D;
  captions/text alternative for videos; WCAG AA contrast in overlay UI.

RULES
- Fewer, well-used tools. No paid items/API keys without asking.
- Verify licences (code AND assets separately); flag AGPL/no-licence repos
  (Apollo Studio AGPL, davidebalice gallery no licence) — study, don't copy.
- If a reference link is dead/renamed, tell me; never substitute a guess.
- Preview + diff summary before deploy/push. Keep INSTALL-LOG.md updated.
```

---

## 1. 🏝️ Live examples — already built, study these

| Pri | Example | Live | Repo / licence | What to steal → museum fit |
|---|---|---|---|---|
| **P0** | Bruno Simon Folio 2025 | https://bruno-simon.com | https://github.com/brunosimon/folio-2025 · **MIT** (music CC0, server not shared) | Whole-world zones, Rapier physics, day/night, grass/water, map, quality settings, Blender→glTF/KTX pipeline → island + roads + discoverable wings; replace car with walking |
| **P0** | OpenMuseum | https://open-museum-tau.vercel.app (200/canvas) | https://github.com/zDarius21/OpenMuseum · **MIT** | JSON rooms, real-size paintings, gilded frames, spotlights, labels, rope barrier, click-zoom, guided narrated tour → **closest interior template**, one room per category |
| **P0** | Curio | https://blackman99.github.io/curio/ | https://github.com/Blackman99/curio · **MIT** | Rotunda + 8 galleries, exhibit cases, card-catalogue archive, click-floor-to-go, list fallback → lobby + rooms + archive so house never grows |
| **P0** | Stargazer Islands | https://threejs.ryhox.dev/ | https://github.com/ryhox/stargazer-islands · **MIT** | R3F component-per-system island: terrain/ocean/sky/player/UI, day/night, mobile quality tiers → island shell, white house on hilltop |
| **P0** | Walkable City | https://thebaileyperspective.com/walkable-portfolio/demo/ | https://github.com/freak419/walkable-city-street · **MIT code** (names/signs excluded) | Roads, signposts, compass, directory-walks-you-to-door, phone joystick, baked light, non-WebGL fallback → dock→road→house wayfinding |
| P1 | curate.tours | https://curate.tours/ | Closed SaaS, free tier exists | **Inspiration only:** floorplan→walls/doorways, frames/placards, video loops, plinths, guided path. Prototype free before building |
| P1 | Village Portfolio | https://village-portfolio.vercel.app (200/canvas) | No repo found · inspiration only | Gold markers, press-E doors, building=chapter, map/fast-travel, CV fallback, reduced-motion → door interaction pattern |
| P1 | Helicon / Runek | https://helicon.nullorder.org | https://github.com/nullorder/runek · licence check before reuse | Procedural island + mansion as single JSON, no binary assets, R3F9+Rapier+ecctrl → world-as-data idea |
| P1 | Roam house | https://wilsonwu-ai.github.io/roam-3d/ | https://github.com/wilsonwu-ai/roam-3d · licence not stated | 3-floor procedural house, stairs, Octree+Capsule collision, minimap, room labels → interior circulation |
| P1 | Enzo Arjona room | https://enzo-arjona.vercel.app | https://github.com/arjonaenzo/portfolio · licence not stated | Small walkable room, 4 stations, hidden SEO text, classic fallback → MVP scope + a11y/SEO from day 1 |
| P2 | My Room in 3D | https://my-room-in-3d.vercel.app | https://github.com/brunosimon/my-room-in-3d/ · **no licence — study only** | Baked lighting, day/night shader, TV video surfaces, Draco/Basis → rich room, cheap on phones |
| P2 | Henry Heffernan | https://henryheffernan.com/ (200/canvas) | https://github.com/henryjeff/portfolio-website · **MIT** | Iframe inside 3D monitor, zoom-to-screen, standalone 2D site → click exhibit screen → real web UI |
| P2 | Jesse's Ramen | https://jesse-zhou.com/ | https://github.com/enderh3art/Ramen-Shop · **no licence — inspiration only** | One diorama as menu, diegetic content, baked light, KTX2, themed loader → one memorable house > huge empty world |
| P2 | Harshana island | https://harshanalf.netlify.app/ | https://github.com/UchihaIthachi/portfolio_3D · licence not stated | Sail/fly around island, guided tour, device tiers, crawlable site under 3D → arrival experience |

⚠️ Flagged: **Antarang** walkable R3F art museum — only case-study page verified
(https://www.shreyanshkumarsingh.com/projects/antarang-3d-art-museum-react-three-fiber),
no live URL/licence verified, so not counted. Follow up before using.

## 2. 🧱 Starters / walk controls / physics (all MIT unless flagged)

| Pri | Item | Link | Install (verified) | Use |
|---|---|---|---|---|
| **Must** | React Three Fiber | https://github.com/pmndrs/react-three-fiber | `npm install three @types/three @react-three/fiber` | Core renderer; v9↔React 19, v8↔React 18 |
| **Must** | drei | https://github.com/pmndrs/drei | `npm install @react-three/drei` | PointerLockControls, KeyboardControls, useGLTF, Environment, Html/Text labels, MeshReflectorMaterial, PerformanceMonitor |
| **Must** | ecctrl | https://github.com/pmndrs/ecctrl (live https://ecctrl.app) | `npm install ecctrl` + peers three/react/@react-three/fiber/@react-three/rapier | Ready walker, touch controls, animation states |
| **Must** | @react-three/rapier | https://github.com/pmndrs/react-three-rapier | `@react-three/rapier` | Walls/plinths/stairs colliders, exhibit proximity sensors |
| Should | BVHEcctrl | https://github.com/pmndrs/bvhecctrl | `bvhecctrl` | Lighter walker, no physics engine — alternative if Rapier heavy |
| Should | Three.js examples | https://github.com/mrdoob/three.js/ | `three` | games_fps Octree+Capsule pattern, loaders ground truth |
| Should | three-mesh-bvh | https://github.com/gkjohnson/three-mesh-bvh | `three-mesh-bvh` | Fast picking on dense meshes, collision without Rapier |
| Should | react-postprocessing | https://github.com/pmndrs/react-postprocessing | `npm install @react-three/postprocessing` | Subtle bloom/vignette; add last, few effects |
| Should | gltfjsx | https://github.com/pmndrs/gltfjsx | `npx gltfjsx [Model.glb] --transform --types` | GLB→typed JSX, Draco/prune/WebP |
| Should | glTF-Transform | https://github.com/donmccurdy/glTF-Transform | `npm install --global @gltf-transform/cli` | Batch Draco/meshopt, texture budgets |
| Should | OpenMuseum (above) | https://github.com/zDarius21/OpenMuseum | — | Museum data model / tour structure |
| Optional | recast-navigation-js | https://github.com/isaac-mason/recast-navigation-js | `npm install recast-navigation` | Navmesh, click-to-walk, NPC visitors; later |
| Optional | react-three-next | https://github.com/pmndrs/react-three-next | `npx create-r3f-app next my-app` | Only if Next DOM pages + 3D needed |
| Optional | Runek | https://github.com/nullorder/runek | `npx @runek/cli init` | Procedural house/terrain/props, young project |
| ⚠️ | react-fiber-3d-gallery | https://github.com/davidebalice/react-fiber-3d-gallery | clone | **No licence found — UX reference, do not copy code** |
| ⚠️ | Apollo Studio archviz | https://github.com/aykutsp/apollo-studio.git | clone | **AGPL-3.0/commercial dual — layout ideas only** |

## 3. 🎁 Free assets — pick ONE visual language

**Stylised low-poly (recommended: fast, coherent, mobile-safe)**
- Kenney — all asset pages **CC0** (https://kenney.nl/support):
  Nature Kit 330 https://kenney.nl/assets/nature-kit ·
  City Roads 90 https://kenney.nl/assets/city-kit-roads ·
  City Suburban 40 https://kenney.nl/assets/city-kit-suburban ·
  Furniture 140 https://kenney.nl/assets/furniture-kit
- Quaternius https://quaternius.com/license.html — **not blanket CC0**:
  free in finished projects, no redistributing raw assets; save licence at
  download. Stylized Nature https://quaternius.com/packs/stylizednaturemegakit.html ·
  House Interior https://quaternius.com/packs/ultimatehomeinterior.html (check tier)

**Realistic PBR (heavier — decimate + KTX2)**
- Poly Haven **CC0** https://polyhaven.com/license · HDRIs https://polyhaven.com/hdris ·
  Textures https://polyhaven.com/textures · Models/frames/furniture https://polyhaven.com/models
  (1K–2K only for web)
- ambientCG **CC0** https://docs.ambientcg.com/license/ — paving/asphalt/wood/plaster

⚠️ Sketchfab https://help.sketchfab.com/en/articles/16152217-downloading-3d-models —
per-model licence only; prefer CC0, CC-BY with credit, avoid NC/ND/SA/Editorial;
screenshot licence+author+date. Last resort for a missing prop.

Small things that sell it: procedural picture frames + own textures (lighter
than scans), wall labels, rope barriers, benches, lamps, signposts, trees
instanced, road markings, dock + boat, day/night toggle, ambient birds/water
sound with mute, guestbook/contact desk in lobby, archive room, custom 404
(your saved Lost at Sea reference).

## 4. ⚡ Performance / mobile / loading / accessibility

| Pattern | Verified link | Rule |
|---|---|---|
| drei PerformanceMonitor | https://drei.docs.pmnd.rs/performances/performance-monitor | Owns DPR step-down; flipflops=3, onFallback locks low |
| drei AdaptiveDpr | https://drei.docs.pmnd.rs/performances/adaptive-dpr | Temporary drop while moving — don't fight PerformanceMonitor |
| R3F scaling performance | https://r3f.docs.pmnd.rs/advanced/scaling-performance | Instancing, reuse, LOD, demand frameloop, few hundred draw calls |
| @pmndrs/detect-gpu | https://github.com/pmndrs/detect-gpu (MIT) | Tier 0 = 2D fallback; pair with PerformanceMonitor |
| R3F Canvas fallback | https://github.com/pmndrs/react-three-fiber/blob/HEAD/docs/API/canvas.mdx | DOM fallback + error boundary; cap DPR |
| drei useProgress | https://drei.docs.pmnd.rs/loaders/progress-use-progress | Real % loader + "View 2D" escape |
| drei useVideoTexture | https://drei.docs.pmnd.rs/loaders/video-texture-use-video-texture | One video, 480–720p, muted/playsInline, poster, pause off-screen |
| prefers-reduced-motion | https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion | No auto-tour/parallax; jump cuts or 2D; honour live in JS |

**Tier ladder:** Tier 0/no-WebGL/reduced-motion → 2D DOM portfolio ·
Tier 1 mobile low DPR 1, no shadows/post, posters · Tier 2 DPR ≤1.5,
baked shadows, one video · Tier 3 desktop DPR ≤2, full effects, free walk.
**Default = guided tour** (predictable, accessible, mobile); free walk is an
optional desktop extra, never the only route to content. Every exhibit also
exists as a DOM link/button in tab order.

## 5. 🎨 From your saved Instagram UI/UX list (companion file)

Must-haves for the agent building this: UI/UX Pro Max
https://github.com/nextlevelbuilder/ui-ux-pro-max-skill · Taste Skill
https://github.com/Leonxlnx/taste-skill · Impeccable
https://github.com/pbakaus/impeccable · awesome-design-md
https://github.com/VoltAgent/awesome-design-md. Motion/GSAP/Lenis only where
they earn it; paid/gated items (Planes, Arc UI Pro, Scrolltide gated prompts,
Moonlit.chat unverified) stay excluded. Full list: `ui-ux-portfolio-prompt.md`.

## Recommended build synthesis
Shell = Stargazer island + Walkable City wayfinding · Interior = OpenMuseum
JSON exhibits + Curio rotunda/archive · Movement = ecctrl+Rapier, press-E
doors · Screens = Henry iframe pattern + baked-light video surfaces ·
Fallbacks non-negotiable from day 1. Licence-safe core (MIT): Bruno Folio,
OpenMuseum, Curio, Stargazer, Walkable City, Henry, ecctrl/drei/R3F/Rapier.
Everything else = inspiration only until licence verified.

## Update 2026-12-24 — Arvind decisions
- Versailles-style grand hall as central space.
- Guides: NOT black cat. Proper new humanoid robots, Tesla Optimus-style look, but original design/no Tesla branding for public portfolio.
- Add: garden/fountain, day-night, video theatre, AI tools room, timeline corridor, guestbook, guided tour + minimap, ambient music, easter eggs, 2D fallback.

## Deployment structure — Arvind 2026-12-24
Existing portfolio stays. Build 3D museum as separate route/subdomain e.g. /museum or museum.yourdomain, linked from old portfolio with prominent button; museum links back to classic portfolio. Do not replace/break old site.


---
# 3D Skills for Claude — Arvind Museum Portfolio
Checked 2026-12-24. Real installable Claude/Agent Skills distinguished from libraries/docs/MCP.

## Copy-paste install prompt (give Claude Code / Cursor)
```
Install only MUST skills below, verify each SKILL.md before installing, log in INSTALL-LOG.md, do not install duplicates/conflicting Three.js versions. Target current three/R3F9/drei10 unless repo pins otherwise.
1) npx skills add cloudai-x/threejs-skills
2) R3F best practices from emalorenzo/three-agent-skills (check repo licence first; sources conflict MIT vs none — if unclear, read rules, don't copy)
Use them for: island, Versailles white museum, rooms, humanoid robot guides (original, not Tesla copy), walk+guided+2D fallback, performance.
Libraries (not skills): npm i three @react-three/fiber @react-three/drei @react-three/rapier ecctrl ; gltf pipeline via gltf-transform/gltfjsx per skill docs.
Ask before Blender MCP / paid / AGPL items.
```

## MUST — real Claude skills
| Skill | Link | Covers | Install (official in README) | Licence/activity |
|---|---|---|---|---|
| CloudAI-X threejs-skills | https://github.com/CloudAI-X/threejs-skills | fundamentals, geometry/instancing, PBR, lighting/shadows/HDR, textures/KTX2, animation, glTF Draco/meshopt, shaders/TSL, postprocessing, interaction, performance, R3F9.8/drei10.7, asset pipeline gltf-transform, physics, exporters. Targets three r188 | `npx skills add cloudai-x/threejs-skills` or `gh skill install cloudai-x/threejs-skills --all --agent claude-code` or copy skills/* to ~/.claude/skills/ | MIT, 5568 stars, updated 2026-12-23 |
| emalorenzo three-agent-skills (r3f+three best practices) | via https://snyk.io/articles/top-claude-skills-3d-modeling-game-dev-shader-programming/ (repo slug emalorenzo/three-agent-skills in sources) | 70+ R3F rules, drei, rapier, postprocessing, zustand; never setState in useFrame | sources: `npx skills add emalorenzo/three-agent-skills --skill r3f-best-practices -a claude-code` | Licence conflict in sources (MIT vs none), last push 2026-01-28 per source — verify in repo |

## SHOULD — real skills, pick one not all
| Skill | Link | Covers | Install | Licence |
|---|---|---|---|---|
| blender-web-3d | https://github.com/czlonkowski/blender-web-3d-skill | headless Blender procedural modelling, GLB export, gltf-transform traps, shaders, batching/performance, draw calls | `/plugin marketplace add czlonkowski/blender-web-3d-skill` then `/plugin install blender-web-3d@blender-web-3d` | MIT |
| Game Forge | https://github.com/efeislekel/game-forge-claude-skill | Three.js game: graphics, camera, level/procedural, physics/collision, performance/QA — useful walk/level | `npx skills add efeislekel/game-forge-claude-skill -a claude-code` | bundle MIT modules per README |
| FreekHeijting Three.js package | https://github.com/FreekHeijting/Three.js-Claude-Skill-Package | 24 skills WebGL/WebGPU/R3F/drei/physics/shaders/IFC archviz-ish, r160+/R3F8 older | clone/submodule per README (note README clone URL points OpenAEC-Foundation — verify) | check repo |
| blender-pro / r3f (arupbiswas09) | https://verified-skill.com/skills/arupbiswas09/claude_skills/blender-pro , https://verified-skill.com/skills/arupbiswas09/claude_skills/r3f | Blender4 modelling/UV/PBR/rig/glTF web budgets; R3F patterns | vskill install shown on site for r3f; check blender-pro page | check |

## MCP / libraries / docs — NOT skills
- MCP for Blender (formerly blender-mcp): https://github.com/ahujasid/mcp-for-blender — Claude drives live Blender. Install: `claude mcp add blender uvx mcp-for-blender` + `uvx mcp-for-blender install-addon`, Blender3+. Third-party, not Blender Foundation. SHOULD if modelling museum/robot in Blender.
- ecctrl: https://github.com/pmndrs/ecctrl — walk character controller R3F+Rapier, MIT, `npm install ecctrl` + peers three/@react-three/fiber/@react-three/rapier/drei. MUST library for walk.
- Rapier/drei/R3F/postprocessing: libraries covered by skills above; install via npm per skill, versions must match React (R3F9=React19, R3F8=React18).
- glTF pipeline: gltf-transform + gltfjsx covered in CloudAI-X asset-pipeline/loaders skills; Draco/meshopt/KTX2.
- Shaders/WebGL: covered CloudAI-X threejs-shaders + FreekHeijting; no separate must skill verified.
- Archviz/museum: no dedicated verified Claude skill found; use OpenMuseum/Curio references + IFC skill in FreekHeijting + blender-web-3d.

## Avoid / caution
Duplicate Three.js skill packs with old versions (r160/R3F8) alongside r188 pack; AGPL R3F skill seen in directories; unnamed/paid asset generators in game bundles excluded. Read SKILL.md scripts before install.
# 3D Museum Improvements — Arvind localhost:3999/3d
Checked 2026-12-24 from screenshot. Keep real-time day/night sync; fix darkness, robots, cars, clock tower, movement/UX.

## Diagnosis
Night too black/flat, museum olive not white Versailles, plaza empty grey, robots bulky green toy-like walking poorly, cars/buildings blocks, clock tower crude, fountain weak, no island/garden/roads reading, movement poor.

## Art direction decision (P0)
No verified CC0 realistic Tesla-like humanoid exists. Pick ONE:
A Stylized coherent (fast): RobotExpressive CC0 + Kenney/Quaternius.
B Proper realistic (Arvind preference): custom original white humanoid + custom Versailles house/clock tower, Poly Haven/ambientCG materials/lamps/trees, Khronos CarConcept proper car. Do not mix styles.

## P0 fixes
1. Lighting/day-night: SunCalc https://github.com/mourner/suncalc BSD-2, drei Sky/Stars/Environment https://github.com/pmndrs/drei MIT. Drive by sun altitude smoothstep, not hour pop. Night: deep blue sky, hemisphere #2a4a7f/#1c2438 0.55-0.9, moonlight #bcd3ff 0.8-1.4, envIntensity 0.22-0.4, exposure 1.15-1.3, warm windows/lamps, fog #16233f matching horizon. ACES/Neutral test, PCFSoft shadows 2048 desktop/1024 mobile, one shadow directional only.
2. Bloom selective: @react-three/postprocessing https://github.com/pmndrs/react-postprocessing MIT, Bloom mipmapBlur luminanceThreshold=1, emissive >1 toneMapped false for lamps/windows/moon only.
3. Movement: ecctrl https://github.com/pmndrs/ecctrl MIT + @react-three/rapier https://github.com/pmndrs/react-three-rapier MIT. Walk default, Shift run, jump off/small, ramp colliders over stairs, simple colliders, camera damp delta-based (maath https://github.com/pmndrs/maath MIT), mobile Joystick/VirtualButton from ecctrl/input. Third-person robot + optional first-person.
4. Robots: RobotExpressive https://threejs.org/examples/models/gltf/RobotExpressive/RobotExpressive.glb CC0, 14 clips Idle/Walking/Wave/ThumbsUp etc, recolor white/graphite as placeholder; final custom humanoid retarget Quaternius Universal Animation Library https://quaternius.itch.io/universal-animation-library (check QAL licence, save text).
5. Cars proper: Khronos CarConcept https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept CC BY 4.0 credit, remove logos, optimize heavy GLB; stylized alt Kenney Car Kit https://kenney.nl/assets/car-kit CC0 GLB.
6. Clock tower: custom white stone tower + procedural animated clock face/hands, warm lit dial at night; stylized alt Kenney Castle Kit https://kenney.nl/assets/castle-kit CC0 modular. Avoid crude Sketchfab CC BY tower as hero.
7. Dressing: Poly Haven Street Lamp 01 https://polyhaven.com/a/street_lamp_01 CC0 instanced, emissive bulb, few real PointLights; Tree Small 02 https://polyhaven.com/a/tree_small_02 CC0 sparingly realistic OR Quaternius Stylized Nature https://quaternius.com/packs/stylizednaturemegakit.html stylized; ambientCG Marble012 https://ambientcg.com/view?id=Marble012 CC0 floors/fountain. Fountain animated water shader/particles.
8. UX: guided cinematic tour CatmullRom getPointAt, play/pause/next/exit, interrupt on input; 2D SVG minimap 10-15Hz dot/heading, clickable rooms; exhibit cards; 2D fallback.

## P1 performance
detect-gpu https://github.com/pmndrs/detect-gpu MIT initial tier + drei PerformanceMonitor runtime; DPR caps 1/1.5/2, instancing trees/lamps/posts/frames, drei Detailed LOD, merged static architecture, lazy-load rooms, no setState in useFrame. Stack React19+R3F9+drei10+Rapier2, ecctrl needs three>=0.184/R3F>=9.4/Rapier>=2.2. Install: npm i three @react-three/fiber @react-three/drei @react-three/rapier @react-three/postprocessing postprocessing ecctrl suncalc @pmndrs/detect-gpu
Skills: npx skills add cloudai-x/threejs-skills

## Licence cautions
Quaternius current QAL: use in product ok, no redistributing raw assets, save licence; Sketchfab per-model, free != CC0; Kenney GLB needs colormap.png; Poly Haven glTF pack to GLB 1K textures; CarConcept CC BY credit.

## Copy-paste Claude prompt
```
Fix my 3D museum at /3d step-by-step, screenshot before/after each step, do not break old portfolio (museum separate /museum link).
Install/use threejs-skills first. Keep real-time day/night sync but make night bright beautiful Versailles garden: SunCalc sun/moon, drei Sky/Stars/Environment, hemisphere+moonlight, warm lamps/windows, fog matching horizon, selective bloom threshold 1, ACES, soft shadows one directional.
Replace blocky robots/cars/clock tower: RobotExpressive CC0 placeholder recolored white/graphite with Wave/Walking/Idle (plan custom original humanoid, no Tesla copy), Khronos CarConcept CC BY optimized logos removed or Kenney cars if stylized, custom white clock tower animated lit dial.
Movement ecctrl+Rapier walk/run, ramp stair colliders, smooth damped camera, mobile joystick, guided tour interruptible, SVG minimap clickable rooms, exhibit cards.
Performance tiers DPR/shadows/bloom, instancing, LOD, lazy rooms. Verify licences, credits file, INSTALL-LOG.md. Preview screenshots day/sunset/night/mobile before deploy, ask before paid/AGPL.
Acceptance: midnight house/roads/robot clearly visible blue+warm not black; only lamps/windows bloom; robot cannot fall through stairs/doors; tour/minimap work; low tier usable.
```
