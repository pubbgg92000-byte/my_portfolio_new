import { PrintButton } from "@/components/site/print-button";
import { InnerPage } from "@/components/site/inner-page";
import { siteViewport } from "@/components/site/site-shell";
import { pageMetadata } from "@/lib/page-metadata";
import { profile } from "@/content/profile";
import Link from "next/link";
import { casePath } from "@/content/projects/catalog-types";
import { resumeFacts, skills, type Proof } from "@/content/site";

const evidence = ({ slug, label, url }: Proof) => slug
  ? <Link key={label} href={casePath(slug)}>{label}</Link>
  : <a key={label} href={url} target="_blank" rel="noreferrer">{label}<span className="sr-only"> (opens in new tab)</span></a>;

export const viewport = siteViewport;
export const metadata = pageMetadata({
  title: "Résumé",
  description: "Preview or download Arvind M's résumé: frontend developer experience, education, and skills across React, Svelte, JavaScript, and AI automation.",
  path: "/resume",
});

export default function ResumePage() {
  return (
    <InnerPage title="Résumé" intro="Mangalarapu Arvind, software developer. The PDF has the full version." view="gantry" next={[{ why: "The long version", title: "My journey", href: "/journey" }, { why: "Get in touch", title: "Contact", href: "/contact" }]}>
      <p className="hero-actions">
        <a className="button button-key" href={profile.resumeUrl} target="_blank" rel="noreferrer">Open PDF<span className="sr-only"> (opens in new tab)</span></a>
        <a className="button" href={profile.resumeUrl} download>Download</a>
        <PrintButton />
      </p>
      <dl className="facts resume-summary">
        {resumeFacts.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <section id="skills" className="resume-skills" aria-labelledby="skills-title">
        <h2 id="skills-title">How I use my skills</h2>
        <ol>
          {skills.map(({ title, text, tools, work }) => (
            <li key={title}>
              <h3>{title}</h3>
              <div><p>{text}</p><p className="stack">{tools}</p><p className="links"><span className="sr-only">Seen in </span>{work.map(evidence)}</p></div>
            </li>
          ))}
        </ol>
      </section>
    </InnerPage>
  );
}
