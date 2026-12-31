import type { Metadata } from "next";
import Link from "next/link";
import { InnerPage } from "@/components/site/inner-page";
import { siteViewport } from "@/components/site/site-shell";

export const viewport = siteViewport;
export const metadata: Metadata = { title: "Page not found", robots: { index: false, follow: false } };

export default function NotFound() {
  return (
    <InnerPage title="This page doesn’t exist" intro="The link may be old, or the project may have moved.">
      <p className="hero-actions"><Link className="button button-key" href="/#projects">See the work</Link><Link className="button" href="/">Home</Link></p>
    </InnerPage>
  );
}
