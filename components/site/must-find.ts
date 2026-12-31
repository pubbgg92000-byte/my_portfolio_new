import { findProject } from "@/content/projects/catalog";
import type { CatalogProject } from "@/content/projects/catalog-types";

/** For projects named in the page itself: a wrong name should stop the build, not leave a gap. */
export const mustFind = (slug: string): CatalogProject => {
  const project = findProject(slug);
  if (!project) throw new Error(`No project called ${slug}`);
  return project;
};
