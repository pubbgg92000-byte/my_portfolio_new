import { PrintButton } from "@/components/site/print-button";
import { InnerPage } from "@/components/site/inner-page";
import { siteViewport } from "@/components/site/site-shell";
import { pageMetadata } from "@/lib/page-metadata";
import { profile } from "@/content/profile";
import { resumeFacts } from "@/content/site";

export const viewport = siteViewport;
export const metadata = pageMetadata({
  title: "Résumé",
  description: "Preview or download Arvind M's résumé: frontend developer experience, education, and skills across React, Svelte, JavaScript, and AI automation.",
  path: "/resume",
});

export default function ResumePage() {
  return (
    <InnerPage title="Résumé" intro="Mangalarapu Arvind, software developer. The PDF has the full version.">
      <p className="hero-actions">
        <a className="button button-key" href={profile.resumeUrl} target="_blank" rel="noreferrer">Open PDF<span className="sr-only"> (opens in new tab)</span></a>
        <a className="button" href={profile.resumeUrl} download>Download</a>
        <PrintButton />
      </p>
      <dl className="facts resume-summary">
        {resumeFacts.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
    </InnerPage>
  );
}
