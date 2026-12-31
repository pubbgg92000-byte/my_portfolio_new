import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { SiteShell } from "./site-shell";

/** Frame of the smaller pages: a way back, one main heading and a short introduction. */
export function InnerPage({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <SiteShell>
      <div className="wrap inner">
        <p className="back"><Link href="/"><ArrowLeft aria-hidden="true" />Home</Link></p>
        <header><h1>{title}</h1>{intro ? <p>{intro}</p> : null}</header>
        {children}
      </div>
    </SiteShell>
  );
}
