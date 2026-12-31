/** Types and small helpers of the catalog, apart from its text, so browser code can use them without shipping every case study. */
export type Category = "professional" | "independent" | "creative";
export type AssetKind = "real-screenshot" | "design-frame" | "cover";
export type Asset = { src: string; alt: string; width: number; height: number; kind: AssetKind; caption?: string };
export type LinkType = "case-study" | "live" | "code" | "release";
export type ProjectLink = { label: string; url: string; type: LinkType };

export type CatalogProject = {
  id: string;
  slug: string;
  title: string;
  category: Category;
  /** What it is, in two to four words. */
  kind: string;
  /** One line for the index. */
  summary: string;
  role: string;
  teamContext: string;
  status: string;
  year?: string;
  stack: readonly string[];
  /** Best picture for a card or cover. Without one, the page draws a labelled typographic cover. */
  cover?: Asset;
  assets: readonly Asset[];
  links: readonly ProjectLink[];
  featured?: boolean;
  overview: string;
  problem?: string;
  contributions: readonly string[];
  decisions?: readonly { title: string; text: string }[];
  limits: readonly string[];
  /** Words people search for that are not in the text above. */
  keywords?: string;
};

export const CATEGORY_LABEL: Record<Category, string> = { professional: "Professional", independent: "Independent", creative: "Creative" };
export const casePath = (slug: string) => `/projects/${slug}`;
