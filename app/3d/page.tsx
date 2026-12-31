import { StudioShell } from "@/components/studio/studio-shell";
import { Directory } from "@/components/world/directory";
import styles from "@/components/world/world.module.css";
import { profile } from "@/content/profile";
import { projects } from "@/content/projects/projects";
import { pageMetadata, worldImage } from "@/lib/page-metadata";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://arvind-dev.in";
const description = "Walk or drive through Arvind's portfolio: a 3D mansion on an island with projects, skills, career and résumé. A plain page version is included.";

export const metadata = pageMetadata({ title: "3D Portfolio World", description, path: "/3d", image: worldImage });

/** Tells search engines that this page is a collection of the project case studies. */
const collectionJsonLd = {
  "@context": "https://schema.org",
  "@type": "CollectionPage",
  name: "3D Portfolio World",
  description,
  url: `${siteUrl}/3d`,
  author: { "@type": "Person", name: profile.name, url: siteUrl },
  mainEntity: {
    "@type": "ItemList",
    itemListElement: projects.map((project, i) => ({ "@type": "ListItem", position: i + 1, name: project.title, url: `${siteUrl}/projects/${project.slug}` })),
  },
};

/**
 * Runs while the page is still being read, before anything is painted: a visitor who came for the world sees it opening
 * and not the plain page first. Without JavaScript nothing happens and the plain page stays.
 */
const OPENING_SCRIPT = `try{if(!new URLSearchParams(location.search).has("fallback")&&!matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.dataset.world=new Date().getMonth()%11>1?"summer":"winter"}catch(e){}`;

export default function StudioPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd).replace(/</g, "\\u003c") }} />
      <script dangerouslySetInnerHTML={{ __html: OPENING_SCRIPT }} />
      <StudioShell>
        <main className={styles.fallback}><Directory standalone /></main>
      </StudioShell>
    </>
  );
}
