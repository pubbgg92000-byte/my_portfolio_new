import { profile } from "./profile";
import type { Category } from "./projects/catalog-types";

/** Words and lists for the 2D site. Project content lives in `projects/catalog.ts`. */
export const site = {
  name: profile.shortName,
  role: "Frontend Developer & Product Builder",
  place: "Hyderabad, India",
  /** The proof line under the introduction. */
  proof: "Among them: an HR platform of my own, and one codebase behind several meal brands.",
  headline: "Engineering in motion",
  intro: "I build thoughtfully designed web products, reusable interfaces and practical automation.",
  /** The home page mentions the 3D world only once Arvind has approved it for V4. The route itself is unchanged. */
  linkWorld: false,
} as const;

export type Proof = { slug?: string; label: string; url?: string };
/** A skill on the overhead sign of the drive: how it is used, its tools and where to see it. */
export type Skill = { sign: string; title: string; text: string; tools: string; work: readonly Proof[] };

export const skills: readonly Skill[] = [
  {
    sign: "Systems", title: "Start with the system", tools: "Node.js, NestJS, REST, PostgreSQL, Prisma, Cloudflare D1",
    text: "Role-based access, separate data per client and records that can be traced and restored. The part nobody sees carries the rest.",
    work: [{ slug: "staffly", label: "Staffly" }, { slug: "nexadesk", label: "NexaDesk" }, { slug: "studioflow", label: "StudioFlow" }],
  },
  {
    sign: "Layouts", title: "Cut one layout for many brands", tools: "SvelteKit, Next.js, TypeScript, Tailwind CSS",
    text: "Brand differences stay in styling and data, so a new client site does not start from zero.",
    work: [{ slug: "meals-sdk-monorepo", label: "Meals SDK" }],
  },
  {
    sign: "Components", title: "Fill it with parts that repeat", tools: "Svelte, React, TypeScript, Storybook",
    text: "Components with documented props, and the states in between: loading, empty and error.",
    work: [{ slug: "apex-design-system", label: "Apex Design System" }, { slug: "apex-admin-panels", label: "Apex Admin Panels" }],
  },
  {
    sign: "Tests", title: "Check it before anyone else does", tools: "Playwright, Selenium basics, accessibility checks",
    text: "Browser tests that run before a release, at phone and desktop sizes.",
    work: [{ label: "Tests of this site", url: "https://github.com/pubbgg92000-byte/my_portfolio_new/tree/main/tests" }],
  },
  {
    sign: "Automation", title: "Make the next step one press", tools: "Gemini, OpenAI, n8n, agent workflows",
    text: "Automation that takes a repeated job away, and model features with limits and fallbacks.",
    work: [{ slug: "interview-coach", label: "Resume Interview Coach" }, { slug: "openflow", label: "OpenFlow" }],
  },
];

/**
 * The hoardings on the drive, in the order of the road (`STOPS` in components/site/drive/route.ts): the problem, then Arvind's part.
 * `pictures` counts in the project's own `assets`; the cover always comes first. `captions` names every picture.
 * `tone` is the strongest colour of the project's own screens, dark enough for white words on it (4.5 : 1).
 */
export const hoardings = [
  { slug: "meals-sdk-monorepo", tone: "#2f6a22", problem: "Every meal brand needed its own look, with the same subscription steps underneath.", part: "I built client-facing screens and connected plans, subscriptions and client settings to the API.", pictures: [0, 1, 2], captions: ["Phone screens and plan pages", "One brand: home, plans and blog", "The same flows, a second brand", "And a third, from client settings"] },
  { slug: "apex-admin-panels", tone: "#4f4fa8", problem: "Operations staff compare many rows at once, each with dates, amounts and actions.", part: "I built the dashboard screens and matched tables, filters and forms to the API.", pictures: [], captions: ["Departures, figures blurred"] },
  { slug: "apex-design-system", tone: "#1565ad", problem: "Screens built one at a time drift apart.", part: "I built and refined shared Svelte components, with documented props and every state covered.", pictures: [0, 2], captions: ["The Button page in Storybook", "Navigation, cards and form controls", "ActivitySlot in Storybook"] },
  { slug: "mivi-official-website", tone: "#1c5470", problem: "Campaign pages carry a lot of artwork and have short deadlines.", part: "I built product and landing pages to the supplied designs, for desktop, phone and banner sizes.", pictures: [0, 1], captions: ["Black Friday campaign", "Gaming earbuds product page", "Design contest and its form"] },
  { slug: "staffly", tone: "#a32626", problem: "Small companies often run HR from spreadsheets and chat.", part: "I put people, leave, documents and history in one place, with one portal for admins and one for employees.", pictures: [0, 1, 2], captions: ["Admin dashboard", "Find anyone, by status or department", "Know who changed what", "The employee side: leave and requests"] },
  { slug: "studioflow", tone: "#5b3fdb", problem: "In studio chats, half-finished work can reach the customer.", part: "I put one approval step in between: editors report from a private link, and an admin decides what the customer sees.", pictures: [], captions: ["Dashboard with demo data"] },
  { slug: "interview-coach", tone: "#0f6e66", problem: "Generic question lists do not test what your own résumé claims.", part: "I made a coach that asks from your résumé, scores each answer and explains why.", pictures: [], captions: ["Setting up a practice session"] },
] as const;

/** The first chapters of the drive. The facts are those of `journey`. */
export const beginnings = {
  pylon: { tone: "#8a4a14", title: "I started with machines", period: "2017–2021", text: "A diploma, then a B.Tech in mechanical engineering. Fundamentals first, and thinking in systems." },
  shop: { tone: "#07553d", title: "Then came a shop counter", period: "2020–2023", text: "Pricing, stock, suppliers and daily conversations with customers. It taught me to ask what a screen is for before asking how it looks." },
  skills: { tone: "#1f5a94", title: "Then I learned to build for the web", period: "From early 2024", text: "HTML and CSS first, then JavaScript, Svelte and Git, by building small websites. These are the tools I use now." },
  today: { tone: "#b93a19", title: "Today I build whole products", text: "From the interface to the database, and native tools for the Mac." },
} as const;

/** Name of the chapter and of the stop, for the bar under the drive. The hoardings add their own names. */
export const chapters = { start: ["Beginnings", "Start"], pylon: ["Beginnings", "Mechanical engineering"], shop: ["Beginnings", "The grocery"], skills: ["Learning", "The web"], today: ["Today", "Daylight"], team: "With teams", own: "My own products" } as const;

export type JourneyStep = { period: string; title: string; place: string; text?: string; skills: readonly string[]; /** Case studies of the projects named in the text. */ projects?: readonly string[] };

export const journey: readonly JourneyStep[] = [
  { period: "2017", title: "Mechanical Engineering", place: "Diploma, St. Mary's Group of Institutions", skills: ["Engineering fundamentals", "Analytical thinking"] },
  { period: "2017–2021", title: "Bachelor of Technology", place: "Mechanical Engineering, Holy Mary Group of Institutions", skills: ["Systems thinking", "Project execution"] },
  { period: "2020–2023", title: "Business operations", place: "Local grocery operations", text: "Pricing, stock, suppliers and daily conversations with customers. It taught me to ask what a screen is for before asking how it looks.", skills: ["Customers", "Pricing", "Inventory"] },
  { period: "Early 2024", title: "Into software", place: "Independent learning", text: "HTML and CSS first, then JavaScript, Svelte and Git, by building small websites.", skills: ["HTML", "CSS", "JavaScript", "Svelte", "Git"] },
  { period: "2024–2025", title: "Frontend developer", place: "Startup product team", text: "Subscription and admin workflows turned into responsive screens, and shared components that other screens could use.", skills: ["Svelte", "Tailwind CSS", "REST APIs", "Component systems"] },
  { period: "2025", title: "AI-supported engineering", place: "Independent experiments", text: "Prompts, agents and automation as everyday development tools, with tests to check the result.", skills: ["Prompt engineering", "Agents", "n8n", "Playwright"] },
  { period: "2026", title: "Frontend and product building", place: "Independent work", text: "Complete products from interface to database: Staffly, NexaDesk, StudioFlow and native Mac tools.", skills: ["Next.js", "NestJS", "Three.js", "Swift"], projects: ["staffly", "nexadesk", "studioflow", "snowdesk", "openflow"] },
];

/** The four-step version for the home page. */
export const journeyShort = [
  { period: "2017–2021", text: "Mechanical engineering" },
  { period: "2020–2023", text: "Business operations" },
  { period: "2024–2025", text: "Frontend development" },
  { period: "2025 onwards", text: "Products and AI automation" },
] as const;

export const certificates = [
  { title: "Generative AI Mastermind", by: "Outskill", year: "2026" },
  { title: "Playwright Automation Testing", by: "Self-directed learning", year: "2026" },
  { title: "AI Automation and Workflow Building", by: "Self-directed learning", year: "2026" },
  { title: "n8n Workflow Automation", by: "Self-directed learning", year: "2026" },
  { title: "Prompt Engineering and AI Tool Usage", by: "Self-directed learning", year: "2026" },
  { title: "Selenium Automation Testing Basics", by: "Course and practice", year: "2024" },
  { title: "Frontend Development with Svelte and Tailwind CSS", by: "Hands-on training", year: "2024" },
] as const;

export const resumeFacts = [
  { label: "Experience", value: "Frontend Developer at Uncommon Design Services, Hyderabad. SaaS interfaces, reusable components, API integration, testing, debugging and support for Cloudflare and Vercel deployments." },
  { label: "Education", value: "B.Tech Mechanical Engineering, Holy Mary Group of Institutions. Diploma Mechanical Engineering, St. Mary's Group of Institutions." },
  { label: "Skills", value: "Svelte, React, JavaScript, HTML, CSS, Tailwind CSS, REST APIs, Git, Cloudflare, Vercel, n8n, prompt engineering and Selenium basics." },
] as const;

export const learning = ["React", "Next.js", "AI agents", "Three.js", "System design", "Basic Python"] as const;
export const building = [
  { slug: "staffly", text: "HR platform with two portals" },
  { slug: "nexadesk", text: "Operations and billing for service businesses" },
  { slug: "openflow", text: "Voice dictation for the Mac" },
] as const;

/** The groups of the full project list, named like the chapters of the drive. `short` is the filter. */
export type ProjectGroup = { id: Category; name: string; short: string; note: string };
export const groups: readonly ProjectGroup[] = [
  { id: "professional", name: "With teams", short: "With teams", note: "Client and company work, 2024–2025" },
  { id: "independent", name: "My own products", short: "My own", note: "Designed and built by me in 2026" },
  { id: "creative", name: "Creative pieces", short: "Creative", note: "Places to look at and wander through" },
];
