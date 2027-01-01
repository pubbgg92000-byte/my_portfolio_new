import Link from "next/link";
import { LatestRepos } from "@/components/site/github";
import { InnerPage } from "@/components/site/inner-page";
import { siteViewport } from "@/components/site/site-shell";
import { pageMetadata } from "@/lib/page-metadata";
import { findProject } from "@/content/projects/catalog";
import { casePath } from "@/content/projects/catalog-types";
import { building, learning } from "@/content/site";

export const viewport = siteViewport;
export const metadata = pageMetadata({
  title: "Current focus",
  description: "What Arvind M is learning and building right now: React, Next.js, AI agents, automation workflows, and interactive web products.",
  path: "/focus",
});

export default function FocusPage() {
  return (
    <InnerPage title="Current focus" intro="What I am building and learning at the moment." view="morning" next={[{ why: "The work", title: "All projects", href: "/#index" }, { why: "Get in touch", title: "Contact", href: "/contact" }]}>
      <dl className="facts now">
        <div><dt>Building</dt><dd><ul>{building.map(({ slug, text }) => <li key={slug}><Link href={casePath(slug)}>{findProject(slug)?.title}</Link>: {text}.</li>)}</ul></dd></div>
        <div><dt>Learning</dt><dd>{learning.join(", ")}.</dd></div>
      </dl>
      <h2 className="sr-only">Activity</h2>
      <LatestRepos count={6} />
    </InnerPage>
  );
}
