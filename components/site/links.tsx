import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { casePath, type CatalogProject } from "@/content/projects/catalog-types";

/** Case study first, then the live site, release and code. Each link says which project it belongs to. */
export function ProjectLinks({ project, study = true }: { project: Pick<CatalogProject, "slug" | "title" | "links">; study?: boolean }) {
  return (
    <p className="links">
      {study ? <Link href={casePath(project.slug)}>Case study<span className="sr-only">: {project.title}</span><ArrowRight aria-hidden="true" /></Link> : null}
      {project.links.map(({ label, url }) => (
        <a key={url} href={url} target="_blank" rel="noreferrer">{label}<span className="sr-only">: {project.title} (opens in new tab)</span><ArrowUpRight aria-hidden="true" /></a>
      ))}
    </p>
  );
}
