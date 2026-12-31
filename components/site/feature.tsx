import Link from "next/link";
import { findProject } from "@/content/projects/catalog";
import { casePath, type CatalogProject } from "@/content/projects/catalog-types";
import { ProjectLinks } from "./links";
import { Shot } from "./shot";

export const mustFind = (slug: string): CatalogProject => {
  const project = findProject(slug);
  if (!project) throw new Error(`No project called ${slug}`);
  return project;
};

type FeatureProps = {
  slug: string;
  /** `half` stacks; `left` and `right` say where the picture goes. */
  layout: "half" | "left" | "right";
  text: string;
  sizes: string;
};

export function Feature({ slug, layout, text, sizes }: FeatureProps) {
  const project = mustFind(slug);
  return (
    <article className={`feature feature-${layout}`} data-reveal data-morph>
      <Link className="feature-picture" href={casePath(slug)} tabIndex={-1} aria-hidden="true">
        <span data-morph-picture><Shot asset={project.cover} title={project.title} kind={project.kind} sizes={sizes} decorative /></span>
      </Link>
      <div className="feature-text">
        <h3><Link href={casePath(slug)}>{project.title}</Link></h3>
        <p className="feature-kind">{project.kind}. {project.role}, {project.teamContext.toLowerCase()}.</p>
        <p>{text}</p>
        <p className="stack">{project.stack.slice(0, 5).join(", ")}</p>
        <ProjectLinks project={project} />
      </div>
    </article>
  );
}
