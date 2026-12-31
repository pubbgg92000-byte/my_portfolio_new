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
/** One layer of the object on the home page: a skill, how it is used, its tools and where to see it. */
export type Layer = { part: string; title: string; text: string; tools: string; work: readonly Proof[]; alt: string };

export const layers: readonly Layer[] = [
  {
    part: "chassis", title: "Start with the system", tools: "Node.js, NestJS, REST, PostgreSQL, Prisma, Cloudflare D1",
    text: "Role-based access, separate data per client and records that can be traced and restored. The part nobody sees carries the rest.",
    work: [{ slug: "staffly", label: "Staffly" }, { slug: "nexadesk", label: "NexaDesk" }, { slug: "studioflow", label: "StudioFlow" }],
    alt: "The graphite chassis of the object on its own.",
  },
  {
    part: "plate", title: "Cut one layout for many brands", tools: "SvelteKit, Next.js, TypeScript, Tailwind CSS",
    text: "Brand differences stay in styling and data, so a new client site does not start from zero.",
    work: [{ slug: "meals-sdk-monorepo", label: "Meals SDK" }],
    alt: "An aluminium plate with a page layout milled out of it joins the chassis.",
  },
  {
    part: "blocks", title: "Fill it with parts that repeat", tools: "Svelte, React, TypeScript, Storybook",
    text: "Components with documented props, and the states in between: loading, empty and error.",
    work: [{ slug: "apex-design-system", label: "Apex Design System" }, { slug: "apex-admin-panels", label: "Apex Admin Panels" }],
    alt: "White content blocks sit in the openings of the plate.",
  },
  {
    part: "glass", title: "Check it before anyone else does", tools: "Playwright, Selenium basics, accessibility checks",
    text: "Browser tests that run before a release, at phone and desktop sizes.",
    work: [{ label: "Tests of this site", url: "https://github.com/pubbgg92000-byte/my_portfolio_new/tree/main/tests" }],
    alt: "A sheet of clear glass covers the blocks.",
  },
  {
    part: "key", title: "Make the next step one press", tools: "Gemini, OpenAI, n8n, agent workflows",
    text: "Automation that takes a repeated job away, and model features with limits and fallbacks.",
    work: [{ slug: "interview-coach", label: "Resume Interview Coach" }, { slug: "openflow", label: "OpenFlow" }],
    alt: "One orange key drops into the opening of the glass.",
  },
];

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
