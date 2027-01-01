import Link from "next/link";
import { InnerPage } from "@/components/site/inner-page";
import { siteViewport } from "@/components/site/site-shell";
import { pageMetadata } from "@/lib/page-metadata";
import { findProject } from "@/content/projects/catalog";
import { casePath } from "@/content/projects/catalog-types";
import { journey } from "@/content/site";

export const viewport = siteViewport;
export const metadata = pageMetadata({
  title: "Journey",
  description: "From mechanical engineering and business operations to frontend development and AI automation: Arvind M's career timeline, milestones, and what's being built now.",
  path: "/journey",
});

export default function JourneyPage() {
  return (
    <InnerPage title="My journey" intro="From machines, to a shop counter, to the web." view="bridge" next={[{ why: "The work", title: "All projects", href: "/#index" }, { why: "The short version", title: "Résumé", href: "/resume" }]}>
      <ol className="timeline journey-steps">
        {journey.map(({ period, title, place, text, skills, projects }) => (
          <li key={title} className="node-card">
            <p className="timeline-when">{period}</p>
            <div>
              <h2>{title}</h2>
              <p className="timeline-where">{place}</p>
              {text ? <p>{text}</p> : null}
              {projects ? <p className="links">{projects.map((slug) => <Link key={slug} href={casePath(slug)}>{findProject(slug)?.title}</Link>)}</p> : null}
              <p className="stack">{skills.join(", ")}</p>
            </div>
          </li>
        ))}
      </ol>
    </InnerPage>
  );
}
