import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { ProjectGallery } from "@/components/projects/project-gallery";
import { ProjectLinks } from "@/components/site/links";
import { Shot } from "@/components/site/shot";
import { SiteShell, siteViewport } from "@/components/site/site-shell";
import { catalog, findProject } from "@/content/projects/catalog";
import { casePath, CATEGORY_LABEL } from "@/content/projects/catalog-types";
import { projects } from "@/content/projects/projects";
import { pageMetadata } from "@/lib/page-metadata";

type ProjectPageProps = { params: Promise<{ slug: string }> };

export const viewport = siteViewport;
export const dynamicParams = false;
export const generateStaticParams = () => catalog.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: ProjectPageProps) {
  const project = findProject((await params).slug);
  if (!project) return {};
  // The share image comes from opengraph-image.tsx in this segment.
  return pageMetadata({ title: project.title, description: project.summary, path: casePath(project.slug), image: null });
}

/** Only the employee account is a published demo. The project's README keeps the administrator accounts private. */
const demoFor = (slug: string) => projects.find((item) => item.slug === slug)?.demoCredentials?.find(({ role }) => role === "Employee");

export default async function ProjectPage({ params }: ProjectPageProps) {
  const { slug } = await params;
  const at = catalog.findIndex((item) => item.slug === slug);
  const project = catalog[at];
  if (!project) notFound();

  const { title, category, kind, summary, role, teamContext, status, year, stack, cover, assets, overview, problem, contributions, decisions, limits, links } = project;
  const pictures = [...(cover ? [cover] : []), ...assets];
  const before = catalog[at - 1], after = catalog[at + 1];
  const demo = demoFor(slug);

  return (
    <SiteShell>
      <article className="wrap study">
        <p className="back"><Link href={`/#project-${slug}`}><ArrowLeft aria-hidden="true" />All projects</Link></p>
        <header className="study-head">
          <div>
            <h1>{title}</h1>
            <p className="study-summary">{summary}</p>
            {links.length ? <ProjectLinks project={project} study={false} /> : null}
          </div>
          <dl>
            <div><dt>Type</dt><dd>{CATEGORY_LABEL[category]}. {kind}</dd></div>
            <div><dt>My role</dt><dd>{role}</dd></div>
            <div><dt>Setting</dt><dd>{teamContext}{year ? `, ${year.replace("-", "–")}` : ""}</dd></div>
            <div><dt>Status</dt><dd>{status}</dd></div>
            <div><dt>Built with</dt><dd>{stack.join(", ")}</dd></div>
          </dl>
        </header>

        <figure className="study-cover">
          <Shot asset={cover} title={title} kind={kind} sizes="(max-width: 860px) 100vw, 92vw" priority />
          {cover?.caption ? <figcaption>{cover.kind === "design-frame" ? "Design frame. " : ""}{cover.caption}</figcaption> : null}
        </figure>

        <div className="study-body">
          <section aria-labelledby="overview"><h2 id="overview">In short</h2><p className="study-lead">{overview}</p></section>
          {problem ? <section aria-labelledby="problem"><h2 id="problem">The problem</h2><p>{problem}</p></section> : null}
          <section aria-labelledby="part"><h2 id="part">{category === "professional" ? "What I did" : "What it does"}</h2><ul>{contributions.map((item) => <li key={item}>{item}</li>)}</ul></section>
          {decisions?.length ? (
            <section aria-labelledby="choices"><h2 id="choices">{category === "professional" ? "How it is built" : "Choices"}</h2><div className="choices">{decisions.map((item) => <div key={item.title}><h3>{item.title}</h3><p>{item.text}</p></div>)}</div></section>
          ) : null}
          <section aria-labelledby="limits"><h2 id="limits">Good to know</h2><ul>{limits.map((item) => <li key={item}>{item}</li>)}</ul></section>
          {demo ? (
            <section aria-labelledby="demo">
              <h2 id="demo">Try it</h2>
              <div>
                <p>Sign in to the employee portal with the published demo account. All people in it are fictional.</p>
                <dl className="demo"><div><dt>Email</dt><dd><code>{demo.email}</code></dd></div><div><dt>Password</dt><dd><code>{demo.password}</code></dd></div></dl>
                <p className="links"><a href={demo.loginUrl} target="_blank" rel="noreferrer">Open the employee portal<span className="sr-only"> (opens in new tab)</span></a></p>
              </div>
            </section>
          ) : null}
        </div>

        {pictures.length > 1 ? (
          <section className="study-pictures" aria-labelledby="pictures">
            <h2 id="pictures">Pictures</h2>
            <ProjectGallery images={pictures} title={title} />
          </section>
        ) : null}

        <nav className="study-next" aria-label="Browse other projects">
          {before ? <Link href={casePath(before.slug)}><span><ArrowLeft aria-hidden="true" />Previous</span><strong>{before.title}</strong></Link> : <i />}
          {after ? <Link href={casePath(after.slug)}><span>Next<ArrowRight aria-hidden="true" /></span><strong>{after.title}</strong></Link> : <i />}
        </nav>
      </article>
    </SiteShell>
  );
}
