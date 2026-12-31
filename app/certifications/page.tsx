import { InnerPage } from "@/components/site/inner-page";
import { siteViewport } from "@/components/site/site-shell";
import { pageMetadata } from "@/lib/page-metadata";
import { certificates } from "@/content/site";

export const viewport = siteViewport;
export const metadata = pageMetadata({
  title: "Certifications",
  description: "Courses, training, and self-directed learning milestones from Arvind M across frontend development, automation testing, and AI tooling.",
  path: "/certifications",
});

export default function CertificationsPage() {
  return (
    <InnerPage title="Certifications" intro="Courses, training and subjects I taught myself." view="street">
      <ol className="timeline">
        {certificates.map(({ title, by, year }) => (
          <li key={title}><p className="timeline-when">{year}</p><div><h2>{title}</h2><p className="timeline-where">{by}</p></div></li>
        ))}
      </ol>
      <p className="links"><a href="/resume.pdf" target="_blank" rel="noreferrer">See them in my résumé (PDF)</a></p>
    </InnerPage>
  );
}
