import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { SiteShell } from "./site-shell";

/** Number in the file name of each view. A retaken picture gets a new one, because browsers keep the old. */
const NUMBER = { bridge: 1, street: 1, gantry: 2, morning: 1, shore: 1 } as const;

type Step = { why: string; title: string; href: string };

/** Frame of the smaller pages: a way back, one main heading, a short introduction, a place on the drive (`scripts/drive-stills.mjs`; at the end where a visitor comes to do something), and two ways on. */
export function InnerPage({ title, intro, view, viewAt = "top", next, children }: { title: string; intro?: string; view?: keyof typeof NUMBER; viewAt?: "top" | "end"; next?: readonly [Step, Step]; children: React.ReactNode }) {
  const picture = view ? <div className={`inner-view${viewAt === "end" ? " inner-view-end" : ""}`}><img src={`/images/site/view-${view}-v${NUMBER[view]}.webp`} srcSet={`/images/site/view-${view}-v${NUMBER[view]}-960.webp 960w, /images/site/view-${view}-v${NUMBER[view]}.webp 1920w`} sizes="(max-width: 860px) 160vw, 92vw" width={1920} height={582} alt="" {...(viewAt === "end" ? { loading: "lazy" } : { fetchPriority: "high" })} decoding="async" /></div> : null;
  return (
    <SiteShell>
      <div className="wrap inner">
        <p className="back"><Link href="/"><ArrowLeft aria-hidden="true" />Home</Link></p>
        <header><h1>{title}</h1>{intro ? <p>{intro}</p> : null}</header>
        {viewAt === "top" ? picture : null}
        {children}
        {viewAt === "end" ? picture : null}
        {next ? (
          <nav className="study-next" aria-label="Where to go next">
            <Link href={next[0].href}><span>{next[0].why}</span><strong>{next[0].title}</strong></Link>
            <Link href={next[1].href}><span>{next[1].why}<ArrowRight aria-hidden="true" /></span><strong>{next[1].title}</strong></Link>
          </nav>
        ) : null}
      </div>
    </SiteShell>
  );
}
