import { profile } from "./profile";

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
export type Skill = { title: string; text: string; tools: string; work: readonly Proof[] };

export const skills: readonly Skill[] = [
  {
    title: "Start with the system", tools: "Node.js, NestJS, REST, PostgreSQL, Prisma, Cloudflare D1",
    text: "Role-based access, separate data per client and records that can be traced and restored. The part nobody sees carries the rest.",
    work: [{ slug: "staffly", label: "Staffly" }, { slug: "nexadesk", label: "NexaDesk" }, { slug: "studioflow", label: "StudioFlow" }],
  },
  {
    title: "Cut one layout for many brands", tools: "SvelteKit, Next.js, TypeScript, Tailwind CSS",
    text: "Brand differences stay in styling and data, so a new client site does not start from zero.",
    work: [{ slug: "meals-sdk-monorepo", label: "Meals SDK" }],
  },
  {
    title: "Fill it with parts that repeat", tools: "Svelte, React, TypeScript, Storybook",
    text: "Components with documented props, and the states in between: loading, empty and error.",
    work: [{ slug: "apex-design-system", label: "Apex Design System" }, { slug: "apex-admin-panels", label: "Apex Admin Panels" }],
  },
  {
    title: "Check it before anyone else does", tools: "Playwright, Selenium basics, accessibility checks",
    text: "Browser tests that run before a release, at phone and desktop sizes.",
    work: [{ label: "Tests of this site", url: "https://github.com/pubbgg92000-byte/my_portfolio_new/tree/main/tests" }],
  },
  {
    title: "Make the next step one press", tools: "Gemini, OpenAI, n8n, agent workflows",
    text: "Automation that takes a repeated job away, and model features with limits and fallbacks.",
    work: [{ slug: "interview-coach", label: "Resume Interview Coach" }, { slug: "openflow", label: "OpenFlow" }],
  },
];

/**
 * The hoardings on the drive, in the order of the road (`STOPS` in components/site/drive/route.ts).
 * `pictures` counts in the project's own `assets`; the cover always comes first. `caption` names every picture.
 */
export const hoardings = [
  { slug: "meals-sdk-monorepo", text: "Several meal brands, one codebase. I built client-facing screens and connected plans, subscriptions and client settings to the API.", pictures: [0, 1, 2], captions: ["Phone screens and plan pages", "One brand: home, plans and blog", "The same flows, a second brand", "And a third, from client settings"] },
  { slug: "apex-admin-panels", text: "Dashboards for departures, purchases and payments. Every row carries dates, amounts and actions and still has to read at a glance.", pictures: [], captions: ["Departures, figures blurred"] },
  { slug: "apex-design-system", text: "Svelte components with documented props and controls, so separate products keep the same spacing and behaviour.", pictures: [0, 2], captions: ["The Button page in Storybook", "Navigation, cards and form controls", "ActivitySlot in Storybook"] },
  { slug: "mivi-official-website", text: "Product and campaign pages for a consumer audio brand, built to supplied designs for desktop, phone and banner sizes.", pictures: [0, 1], captions: ["Black Friday campaign", "Gaming earbuds product page", "Design contest and its form"] },
  { slug: "staffly", text: "HR for small companies in two portals. Administrators manage people, leave and documents. Employees check in and ask for time off.", pictures: [0, 1, 2], captions: ["Admin dashboard", "Find anyone, by status or department", "Know who changed what", "The employee side: leave and requests"] },
  { slug: "studioflow", text: "An editing studio's day in one app. Editors report from a private link, and nothing reaches the customer until an admin approves it.", pictures: [], captions: ["Dashboard with demo data"] },
  { slug: "interview-coach", text: "Upload a résumé and practise the questions it invites. Each answer gets a score, feedback and a likely follow-up.", pictures: [], captions: ["Setting up a practice session"] },
] as const;

export type JourneyStep = { period: string; title: string; place: string; text?: string; skills: readonly string[] };

export const journey: readonly JourneyStep[] = [
  { period: "2017", title: "Mechanical Engineering", place: "Diploma, St. Mary's Group of Institutions", skills: ["Engineering fundamentals", "Analytical thinking"] },
  { period: "2017–2021", title: "Bachelor of Technology", place: "Mechanical Engineering, Holy Mary Group of Institutions", skills: ["Systems thinking", "Project execution"] },
  { period: "2020–2023", title: "Business operations", place: "Local grocery operations", text: "Pricing, stock, suppliers and daily conversations with customers. It taught me to ask what a screen is for before asking how it looks.", skills: ["Customers", "Pricing", "Inventory"] },
  { period: "Early 2024", title: "Into software", place: "Independent learning", text: "HTML and CSS first, then JavaScript, Svelte and Git, by building small websites.", skills: ["HTML", "CSS", "JavaScript", "Svelte", "Git"] },
  { period: "2024–2025", title: "Frontend developer", place: "Startup product team", text: "Subscription and admin workflows turned into responsive screens, and shared components that other screens could use.", skills: ["Svelte", "Tailwind CSS", "REST APIs", "Component systems"] },
  { period: "2025", title: "AI-supported engineering", place: "Independent experiments", text: "Prompts, agents and automation as everyday development tools, with tests to check the result.", skills: ["Prompt engineering", "Agents", "n8n", "Playwright"] },
  { period: "2026", title: "Frontend and product building", place: "Independent work", text: "Complete products from interface to database: Staffly, NexaDesk, StudioFlow and native Mac tools.", skills: ["Next.js", "NestJS", "Three.js", "Swift"] },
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
