import type { Metadata } from "next";
import Link from "next/link";
import { InnerPage } from "@/components/site/inner-page";
import { NearProject } from "@/components/site/near-project";
import { siteViewport } from "@/components/site/site-shell";
import { catalog } from "@/content/projects/catalog";

export const viewport = siteViewport;
export const metadata: Metadata = { title: "Page not found", robots: { index: false, follow: false } };

export default function NotFound() {
  return (
    <InnerPage title="This page doesn’t exist" intro="The link may be old, or the project may have moved.">
      <NearProject items={catalog.map(({ slug, title }) => ({ slug, title }))} />
      <p className="hero-actions"><Link className="button button-key" href="/#index">All projects</Link><Link className="button" href="/contact">Contact</Link></p>
    </InnerPage>
  );
}
