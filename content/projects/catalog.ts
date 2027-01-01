import type { Asset, AssetKind, CatalogProject, ProjectLink } from "./catalog-types";
import { experiments, projects } from "./projects";

/**
 * The one list behind the 2D site: home page, index, case studies, sitemap and link previews.
 *
 * `projects.ts` stays the shared source for names, stacks, links and dates, because the 3D world reads it in array
 * order. This file adds what a case study needs, keyed by slug. Facts come from the project's own README, the résumé
 * or the text already in `projects.ts`. Leave a field out rather than guess.
 */
type Extra = Omit<CatalogProject, "id" | "slug" | "title" | "stack" | "links" | "assets" | "year"> & {
  slug: string;
  year?: string;
  assets?: readonly Asset[];
  stack?: readonly string[];
  /** The live address of SnowDesk is a download page. */
  liveIs?: "release";
};

const P = "/images/projects/", X = "/images/experiments/", S = "/images/site/";
const shot = (src: string, width: number, height: number, alt: string, caption: string, kind: AssetKind = "real-screenshot"): Asset => ({ src, width, height, alt, caption, kind });
const frame = (src: string, width: number, height: number, alt: string, caption: string) => shot(src, width, height, alt, caption, "design-frame");

const PRIVATE_SOURCE = "The source code belongs to the team and is not public.";

const EXTRAS: readonly Extra[] = [
  {
    slug: "meals-sdk-monorepo", category: "professional", kind: "Multi-client meal platform", featured: true,
    summary: "One shared SvelteKit codebase behind several branded meal-subscription websites.",
    role: "Frontend developer", teamContext: "Team project", status: "Past team work",
    overview: "A shared SvelteKit monorepo that supports several meal-subscription websites, each with its own brand, from one reusable foundation.",
    problem: "Each client needed its own look and plan structure. Building every site from zero would have repeated the same subscription flows again and again.",
    contributions: [
      "Built client-facing screens and responsive layouts in SvelteKit and Tailwind CSS.",
      "Connected meal plans, subscription data and client configuration to the API.",
      "Worked within shared component patterns so a new client site could reuse them.",
    ],
    decisions: [
      { title: "One foundation, many brands", text: "Screens read client configuration, so brand differences stay in styling and data instead of separate codebases." },
      { title: "Plan pages built from the same parts", text: "Weight loss, protein and detox plans share one page structure: picture, description, options, price and actions." },
    ],
    limits: [PRIVATE_SOURCE, "The pictures are design frames from the project, not live captures.", "No usage or business figures are published here."],
    cover: frame(`${S}meals-phones-v1.webp`, 1364, 682, "Four phone screens of a meal subscription: the home page and the weight loss, protein and detox plan pages", "Phone screens: home and three plan pages."),
    assets: [
      frame(`${P}meals-7-YSl5uFYX.webp`, 1600, 775, "Four web pages of one meal brand side by side: home, meal plans, how it works and blog", "Home, plans, how it works and blog for one brand."),
      frame(`${S}meals-second-v1.webp`, 1273, 777, "Meal plan page and landing page for a second brand with dark green styling", "The same flows for a second brand."),
      frame(`${S}meals-third-v1.webp`, 974, 739, "Landing page and plan page for a third brand with bright green panels", "A third brand on the shared foundation."),
      frame(`${P}meals-5-CTIBr8FX.webp`, 1584, 779, "Desktop and phone layouts of a meal website with product cards", "Desktop and phone layouts of the same page."),
    ],
    keywords: "ojo meal subscription white label sdk",
  },
  {
    slug: "apex-admin-panels", category: "professional", kind: "Operations dashboards", featured: true,
    summary: "Admin screens for the daily operations of a meals business and a travel business.",
    role: "Frontend developer", teamContext: "Team project", status: "Past team work",
    overview: "Internal dashboards for Apex Meals and Apex Travel. Operations staff use them to follow departures, purchases, deliveries and payments.",
    problem: "Operations teams compare many records at once. The interface has to stay readable when every row carries dates, amounts, states and actions.",
    contributions: [
      "Built dashboard screens with SvelteKit, TypeScript and Tailwind CSS.",
      "Matched tables, filters and forms to the API's data and loading states.",
      "Turned shared design-system components into working admin screens.",
    ],
    decisions: [
      { title: "Tables first", text: "Counts, search and filters sit above the table, so the next action is found without leaving the list." },
      { title: "Detail opens beside the list", text: "Records open in a side panel and edits in a small dialog, which keeps the place in a long table." },
    ],
    limits: [PRIVATE_SOURCE, "Only one design frame is shown. The other screens contain customer-style records and are left out."],
    cover: frame(`${S}apex-departures-v2.webp`, 856, 613, "Apex Travel dashboard: upcoming departures in a table with counts, search and filters. The figures are blurred", "Upcoming departures in Apex Travel. Names and figures are blurred."),
    assets: [],
    keywords: "dashboard table b2b travel meals",
  },
  {
    slug: "apex-design-system", category: "professional", kind: "Component library", featured: true,
    summary: "Reusable Svelte components, documented in Storybook, for dashboards and internal tools.",
    role: "UI system contributor", teamContext: "Team project", status: "Past team work",
    overview: "A Svelte component library used as the base for dashboards and internal tools, with documented props and controls.",
    problem: "Screens built one at a time drift apart. Shared parts keep spacing, states and behaviour the same across products.",
    contributions: [
      "Built and refined reusable components with consistent styling and documented props.",
      "Covered component states, edge cases and layout behaviour for dashboard use.",
      "Supported the Storybook documentation so the team could reuse the parts.",
    ],
    decisions: [
      { title: "Small parts, then patterns", text: "Buttons, inputs and switches come first. Product cards, tables and side navigation are assembled from them." },
      { title: "Documentation next to the component", text: "Storybook lists each prop, its default and a live control, so usage can be checked without reading the source." },
    ],
    limits: [PRIVATE_SOURCE],
    cover: shot(`${S}apex-storybook-v1.webp`, 1765, 772, "Storybook page for the Button component with its properties and controls", "The Button page in Storybook."),
    assets: [
      frame(`${P}apex-design-systems-4-B9Jh9NuM.webp`, 1556, 775, "Component sheet with side navigation, product cards, checkbox, switch, radio and text input", "Component sheet: navigation, cards and form controls."),
      frame(`${P}apex-design-systems-1-CHj4Svf4.webp`, 1600, 602, "Table of button sizes and states", "Button sizes and states."),
      shot(`${P}apex-design-systems-3-CTpcM9mC.webp`, 1600, 735, "Storybook page for the ActivitySlot component", "ActivitySlot in Storybook."),
    ],
    keywords: "ui kit components svelte",
  },
  {
    slug: "mivi-official-website", category: "professional", kind: "Consumer electronics website", featured: true,
    summary: "Product and campaign pages for an Indian consumer audio brand.",
    role: "Frontend developer", teamContext: "Client project, delivered in a team", status: "Site is live and has changed since",
    overview: "Frontend updates for Mivi's official website: product pages, campaign landing pages and responsive content.",
    problem: "Campaign pages carry a lot of artwork and short deadlines, and must match the brand on every screen size.",
    contributions: [
      "Built product-page and landing-page updates to match the supplied designs.",
      "Worked with static-site templates, Tailwind CSS, HTML and JavaScript.",
      "Adapted sale and launch sections for desktop, phone and banner sizes.",
    ],
    limits: ["The live website is maintained by Mivi and may no longer show this work.", PRIVATE_SOURCE],
    cover: frame(`${S}mivi-campaign-v1.webp`, 871, 636, "Mivi Black Friday sale page on desktop and phone, with a product grid below the banner", "Black Friday sale page on desktop and phone."),
    assets: [
      frame(`${P}mivi-products.webp`, 1502, 820, "Gaming earbuds product page with large feature sections", "Gaming earbuds product page."),
      frame(`${P}mivi-design-contest.webp`, 1069, 822, "Design contest landing page beside its registration form", "Design contest page and form."),
    ],
    keywords: "ecommerce 11ty audio",
  },
  {
    slug: "staffly", category: "independent", kind: "HR platform", featured: true,
    summary: "HR software with two portals: admins manage people, leave and documents, and employees check in and ask for time off.",
    role: "Design and full-stack development", teamContext: "Independent project", status: "In development, demo online",
    stack: ["Next.js", "React", "TypeScript", "NestJS", "Prisma", "PostgreSQL"],
    overview: "Staffly is a multi-tenant HR platform. Administrators manage people and policies in one portal. Employees check in, ask for leave and read documents in another.",
    problem: "Small companies often run HR from spreadsheets and chat. Staffly puts the daily records, approvals and history in one place, with access set by role.",
    contributions: [
      "Admin portal: employees, organisation structure, attendance, leave, holidays, announcements, documents and an audit log.",
      "Employee portal: check-in, leave requests and balances, documents and notifications.",
      "REST API with role-based access, tenant separation and restore for deleted records.",
      "A repeatable demo company with 40 fictional employees and 90 days of attendance.",
    ],
    decisions: [
      { title: "Two portals, one API", text: "Admin and employee apps are separate Next.js sites in a monorepo. They share a UI package and typed schemas with the NestJS API." },
      { title: "Nothing disappears silently", text: "Records are archived and can be restored, and changes are written to an audit log that can be filtered by person, type and date." },
      { title: "Sessions built for shared computers", text: "Short access tokens with a refresh chain, and argon2id password hashing." },
    ],
    limits: ["In development. It is not running HR for a real company.", "All people and records in the demo are fictional."],
    cover: shot(`${P}staffly_page-3.webp`, 1600, 753, "Staffly admin dashboard with headcount, pending approvals, holidays and announcements", "Admin dashboard."),
    assets: [
      shot(`${P}staffly_page-2.webp`, 1600, 775, "Staffly employee list with search, filters, status and departments", "Employee list with search and filters."),
      shot(`${P}staffly_page-1.webp`, 1600, 770, "Staffly audit log with filters for action, resource and date", "Audit log."),
      shot(`${P}staffly_page-4.webp`, 1600, 769, "Staffly leave page with balances and requests", "Leave balances and requests."),
      shot(`${P}staffly_page-5.webp`, 1600, 749, "Staffly employee home with check-in, announcements and holidays", "Employee portal home."),
    ],
    keywords: "hrms hr saas multi tenant",
  },
  {
    slug: "nexadesk", category: "independent", kind: "Business operations platform", year: "2026",
    summary: "One app that runs orders, tasks, staff and billing for studios, garages, salons and shops.",
    role: "Design and full-stack development", teamContext: "Independent project", status: "Online, sign-in required",
    overview: "NexaDesk is one SvelteKit application that can be set up for many kinds of service business. The words, fields and features change per client. The workflow underneath stays the same.",
    problem: "A garage calls it a job card and a salon calls it an appointment, but both go from customer to order to bill. Separate apps would repeat the same work.",
    contributions: [
      "Owner control panel, a workspace per client, staff portals and private customer pages for status and invoices.",
      "Seven ready-made packages, from editing studio to garage and salon.",
      "A readable Google Sheets copy of each client's records.",
    ],
    decisions: [
      { title: "A database for every client", text: "A control database knows who the clients are. Each client's customers, orders and payments live in a separate Neon database." },
      { title: "The server picks the client", text: "The signed-in session decides which database is used. A form or request cannot name another one." },
      { title: "Features are granted, then chosen", text: "The owner allows a capability, the client switches it on, and the server checks both." },
    ],
    limits: ["The live address opens a sign-in page. There is no public demo account.", "The picture is a cover, not a screenshot of the workspace."],
    cover: shot(`${X}nexadesk-v1.webp`, 1200, 675, "NexaDesk cover with the line: One platform. Every service business.", "Project cover.", "cover"),
    keywords: "saas billing multi tenant whatsapp",
  },
  {
    slug: "pro-shoot", category: "independent", kind: "Photography website, concept",
    summary: "A photography studio website with albums, services and a booking form.",
    role: "Design and frontend development", teamContext: "Independent project", status: "Demo online",
    stack: ["Next.js", "React", "TypeScript", "GSAP", "Tailwind CSS"],
    overview: "A concept website for a photography studio. It leads with pictures and keeps services, prices and booking one step away.",
    problem: "Photography sites need large pictures and still have to answer practical questions: what do you shoot, what does it cost, how do I book.",
    contributions: [
      "Landing page, portfolio, albums and a lightbox for viewing pictures.",
      "Service, pricing, questions and booking pages with form validation.",
      "Responsive layouts for picture-heavy pages, with scroll motion.",
    ],
    limits: ["A concept project. The studio's text and claims are sample content."],
    cover: shot(`${P}proshoot-gamma.vercel.app_.webp`, 1600, 1031, "Pro Shoot home page: a wedding portrait behind the line Capture Moments. Create Stories. Preserve Forever.", "Home page."),
    assets: [shot(`${P}proshoot-gamma.vercel.app_about.webp`, 1600, 1031, "Pro Shoot about page with a couple's portrait", "About page.")],
    keywords: "photo booking studio",
  },
  {
    slug: "studioflow", category: "independent", kind: "Studio workflow app", featured: true, year: "2026",
    summary: "Keeps an editing studio in order: editors report from a private link, and an admin approves each update before the customer sees it.",
    role: "Design and full-stack development", teamContext: "Independent project", status: "Code public, no hosted demo",
    stack: ["SvelteKit", "TypeScript", "Cloudflare Workers", "D1 and R2", "WhatsApp API"],
    overview: "StudioFlow follows a job through an editing studio. An admin assigns the work, the editor reports progress from a private link, and the customer sees only what has been approved.",
    problem: "Studios pass updates through chat, where half-finished work can reach the customer. StudioFlow puts one approval step in between.",
    contributions: [
      "Dashboard for orders, customers, editors, revenue and the studio schedule.",
      "Private links for editors and customers, without an account to create.",
      "Invoices, receipts and manual payments, with PDF files.",
      "WhatsApp messages for links and bills, and short commands such as START and DONE.",
    ],
    decisions: [
      { title: "Approval is a state, not a habit", text: "A progress update stays pending until an admin accepts it. Only accepted updates reach the customer's page." },
      { title: "Links are stored as hashes", text: "A private link is sent once. The database keeps only its HMAC-SHA256 hash." },
      { title: "One Cloudflare stack", text: "Workers, D1 and R2 run the whole app, with versioned SQL migrations and Zod checks at the edges." },
    ],
    limits: ["Built for a single studio.", "There is no hosted demo. The screenshot shows demo data."],
    cover: shot(`${X}studioflow-v1.webp`, 1280, 720, "StudioFlow dashboard with demo data: order counts, a revenue chart and the studio schedule", "Dashboard with demo data."),
    keywords: "zod sqlite invoice editor",
  },
  {
    slug: "interview-coach", category: "independent", kind: "AI interview practice", featured: true, year: "2026",
    summary: "Turns a résumé into interview questions, then scores each answer and explains why.",
    role: "Design and full-stack development", teamContext: "Independent project", status: "Online",
    overview: "Upload a résumé, choose a target role and practise. The questions come from what the résumé actually says.",
    problem: "Generic question lists do not test the claims on a person's own résumé, and practising alone gives no feedback.",
    contributions: [
      "Résumé upload in PDF, DOCX or TXT, with role, interview type and difficulty.",
      "Technical, project, behavioural and introduction questions.",
      "A score out of 100 for each answer, with feedback, likely follow-ups and a suggested answer.",
      "Retry a question and compare attempts.",
    ],
    decisions: [
      { title: "Keys stay on the server", text: "The browser never receives an AI key. All model calls go through the server." },
      { title: "A second route when the first fails", text: "Gemini writes the session. If it is unavailable, the app falls back to a model from OpenRouter." },
    ],
    limits: ["The score is coaching feedback from an AI model, not a measure of ability.", "Your résumé text is sent to the AI provider to create the questions."],
    cover: shot(`${S}interview-coach-v2.webp`, 1440, 810, "Resume Interview Coach set-up page: résumé upload beside role, interview type and difficulty", "Setting up a practice session."),
    keywords: "ai gemini resume cv openrouter",
  },
  {
    slug: "snowdesk", category: "independent", kind: "macOS desktop app", year: "2026", liveIs: "release",
    summary: "A menu bar app that brings snow, seasons and festivals to the Mac desktop.",
    role: "Design and native development", teamContext: "Independent project", status: "Released, free download",
    overview: "SnowDesk draws weather and small scenes on the desktop. Snow piles up on real windows, birds perch on them, and clicks always go through to the app below.",
    problem: "Desktop decoration usually gets in the way. This one had to be alive and still never block a click or drain a battery.",
    contributions: [
      "Weather that reacts to real windows: snow, rain, leaves, mist and more.",
      "Seasons and festivals that follow the calendar or are chosen by hand.",
      "One shortcut to hide everything, and a battery saver in Low Power Mode.",
    ],
    decisions: [{ title: "Click-through by default", text: "Typing and clicks always reach the app underneath. Holding Command makes the figures draggable." }],
    limits: ["Needs macOS 14 or newer.", "No screenshot is published here yet, so the cover is typographic."],
    keywords: "swift native mac wallpaper",
  },
  {
    slug: "openflow", category: "independent", kind: "macOS voice dictation", year: "2026",
    summary: "Hold a key, speak, and clean text appears at the cursor.",
    role: "Design and native development", teamContext: "Independent project", status: "Code public, build it yourself",
    overview: "OpenFlow turns speech into finished text in any Mac app. It removes filler words, fixes punctuation and matches the tone to the app in front.",
    problem: "Raw dictation needs editing afterwards. OpenFlow does that edit before the text arrives, and keeps the raw version in case it is wrong.",
    contributions: [
      "Hold to talk, hands-free mode and shortcuts that can be recorded.",
      "Speech recognition with the user's own Groq or OpenAI key, or on the device without one.",
      "A cleanup step with a time limit and local rules as the fallback.",
      "Voice commands that rewrite selected text.",
    ],
    decisions: [
      { title: "It never answers, it only rewrites", text: "The cleanup step may fix what was said but not reply to it. If the model is slow or fails, local rules take over." },
      { title: "Keys live in the Keychain", text: "API keys are never written to settings files or logs. There is no account and no analytics." },
    ],
    limits: ["Needs macOS 14 or newer and a local build.", "With a cloud key, recordings go to that provider.", "An independent project, not affiliated with Wispr AI.", "No screenshot is published here yet, so the cover is typographic."],
    keywords: "swift native mac speech whisper voice",
  },
  {
    slug: "mood-clock", category: "independent", kind: "Always-on display", year: "2026",
    summary: "A calm wall clock with live weather and themes that follow the day.",
    role: "Design and development", teamContext: "Independent project", status: "Online, with Android build files",
    overview: "Mood Clock turns a spare screen into a clock. The scene changes from day to night, and the whole picture drifts slowly to protect the screen.",
    problem: "A screen left on for hours can burn in, and a bright clock is unpleasant at night.",
    contributions: [
      "Clock, date and local weather over painted day and night themes.",
      "A slow drift that keeps any pixel from showing the same thing for hours.",
      "One codebase for the web and an Android app.",
    ],
    limits: ["Weather needs permission to use the device's location.", "The Android app is not in a store."],
    cover: shot(`${X}mood-clock-v1.webp`, 1280, 720, "Mood Clock showing time, date and weather over misty mountains", "Day theme with weather."),
    keywords: "capacitor android weather display",
  },
  {
    slug: "sculpt-verse", category: "creative", kind: "Sculpture studio website", featured: true,
    summary: "A website for made-to-order sculptures, from first idea to installation.",
    role: "Design and frontend development", teamContext: "Independent project", status: "Demo online",
    stack: ["Next.js", "React", "TypeScript", "GSAP", "Three.js"],
    overview: "A website for custom sculptures and garden features. It shows the finished pieces first, then explains how one is planned, made and installed.",
    problem: "A made-to-order sculpture is a slow and unusual purchase. Visitors need to see the craft and understand the steps before they ask for a quote.",
    contributions: [
      "Home, portfolio, services, process, pricing and contact pages.",
      "A six-step explanation of the work, from consultation to installation.",
      "Scroll motion that supports the pictures without hiding the text.",
    ],
    limits: ["In development. Some content is sample text."],
    cover: shot(`${P}sculptverse_hero.webp`, 1600, 858, "Sculpt Verse home page: a life-size giraffe sculpture in a garden with the line Custom sculptures for real spaces", "Home page."),
    assets: [
      shot(`${P}sculptverse_2.webp`, 1600, 610, "Row of featured garden sculptures lit at night", "Featured projects."),
      shot(`${P}sculpt-verse.vercel.app_services.webp`, 1600, 1031, "Services page with animal and garden sculptures", "Services page."),
    ],
    keywords: "sculptverse garden art",
  },
  {
    slug: "forest-life", category: "creative", kind: "Cinematic nature website", featured: true, year: "2026",
    summary: "Floating islands, slow light and ambient sound, told by scrolling.",
    role: "Design and frontend development", teamContext: "Independent experiment", status: "Online",
    overview: "EDEN is a short scrolling story about floating botanical worlds. It is an experiment in atmosphere: depth, particles, sound and pace.",
    contributions: [
      "Layered scenes with depth and slow particles.",
      "Scroll-led movement with GSAP, Framer Motion and Lenis.",
      "Ambient sound that supports the scene.",
    ],
    limits: ["An experiment. It loads large pictures and opens with a loading screen.", "The source code is not public."],
    cover: shot(`${X}eden-v1.webp`, 1280, 720, "EDEN opening scene: a small floating island with a sapling above a sea of clouds", "Opening scene."),
    keywords: "eden forest botanical",
  },
  {
    slug: "3d-animal-world", category: "creative", kind: "Interactive 3D meadow", featured: true, year: "2026",
    summary: "A new meadow on every visit, with animals that eat, drink, rest and hunt for themselves.",
    role: "Design and 3D development", teamContext: "Independent experiment", status: "Online",
    stack: ["React", "React Three Fiber", "Three.js", "Vite"],
    overview: "Wild Trails grows a meadow from a seed and fills it with moose, deer, bears, foxes and rabbits. Each animal follows its own hunger, thirst and energy.",
    contributions: [
      "Terrain, water and forest placed from a seed, so a world can be shared by its address.",
      "Animals that choose what to do from their own needs.",
      "Daylight, ponds and streams, and commands that guide the animals.",
    ],
    limits: ["Needs WebGL and works best on a computer.", "The first load prepares the scene and takes a while."],
    cover: shot(`${X}wild-trails-v1.webp`, 1200, 675, "Wild Trails meadow with deer around a pond ringed by rocks and reeds", "Deer at the pond."),
    keywords: "r3f three wildlife simulation game",
  },
];

const linksOf = (title: string, live?: string, code?: string, liveIs: "live" | "release" = "live"): ProjectLink[] => [
  ...(live ? [{ label: liveIs === "release" ? "Download" : "Live site", url: live, type: liveIs }] : []),
  ...(code ? [{ label: "Code", url: code, type: "code" as const }] : []),
];

/** All 15 projects, in the order the site shows them. */
export const catalog: readonly CatalogProject[] = EXTRAS.map(({ liveIs, ...extra }) => {
  const base = [...projects, ...experiments].find((item) => item.slug === extra.slug);
  if (!base) throw new Error(`catalog.ts describes "${extra.slug}", which is not in projects.ts`);
  return {
    id: base.slug, title: base.title, stack: base.technologies, assets: [], year: "year" in base ? base.year : undefined,
    ...extra,
    links: linksOf(base.title, base.liveUrl, base.githubUrl, liveIs),
  };
});

export const findProject = (slug: string) => catalog.find((item) => item.slug === slug);
