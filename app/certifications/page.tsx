import { InnerPage } from "@/components/site/inner-page";
import { siteViewport } from "@/components/site/site-shell";
import { pageMetadata } from "@/lib/page-metadata";
import { certificates } from "@/content/site";

/** How `content/site.ts` names what was learned without a course. */
const SELF = "Self-directed learning";

export const viewport = siteViewport;
export const metadata = pageMetadata({
  title: "Certifications",
  description: "Courses, training, and self-directed learning milestones from Arvind M across frontend development, automation testing, and AI tooling.",
  path: "/certifications",
});

export default function CertificationsPage() {
  return (
    <InnerPage title="Certifications" intro="Courses, training and subjects I taught myself." view="street" next={[{ why: "The work", title: "All projects", href: "/#index" }, { why: "Learning now", title: "Current focus", href: "/focus" }]}>
      {[{ name: "Courses and training", list: certificates.filter(({ by }) => by !== SELF) }, { name: "Self-taught", list: certificates.filter(({ by }) => by === SELF) }].map(({ name, list }) => (
        <section key={name} className="courses" aria-label={name}>
          <h2>{name}</h2>
          <ul>{list.map(({ title, by, year }) => <li key={title}><h3>{title}</h3><p>{by === SELF ? year : `${by}, ${year}`}</p></li>)}</ul>
        </section>
      ))}
    </InnerPage>
  );
}
