import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { SiteShell } from "./site-shell";

/** Frame of the smaller pages: a way back, one main heading, a short introduction, and a place on the drive (`scripts/drive-stills.mjs`). */
export function InnerPage({ title, intro, view, children }: { title: string; intro?: string; view?: "bridge" | "street" | "gantry" | "morning" | "shore"; children: React.ReactNode }) {
  return (
    <SiteShell>
      <div className="wrap inner">
        <p className="back"><Link href="/"><ArrowLeft aria-hidden="true" />Home</Link></p>
        <header><h1>{title}</h1>{intro ? <p>{intro}</p> : null}</header>
        {view ? <div className="inner-view"><img src={`/images/site/view-${view}-v1.webp`} srcSet={`/images/site/view-${view}-v1-960.webp 960w, /images/site/view-${view}-v1.webp 1920w`} sizes="(max-width: 860px) 160vw, 92vw" width={1920} height={582} alt="" fetchPriority="high" decoding="async" /></div> : null}
        {children}
      </div>
    </SiteShell>
  );
}
