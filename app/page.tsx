import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Clip } from "@/components/site/clip";
import { CopyEmail } from "@/components/site/copy-email";
import { mustFind } from "@/components/site/must-find";
import { LatestRepos } from "@/components/site/github";
import { ProjectLinks } from "@/components/site/links";
import { ProjectIndex, type IndexItem } from "@/components/site/project-index";
import { SiteShell, siteViewport } from "@/components/site/site-shell";
import { Drive, DriveButton } from "@/components/site/drive/drive";
import { Shot } from "@/components/site/shot";
import { HomeScrollMemory } from "@/components/scroll/home-scroll-memory";
import { beginnings, chapters, hoardings, site, skills, groups } from "@/content/site";
import { catalog } from "@/content/projects/catalog";
import { casePath, CATEGORY_LABEL } from "@/content/projects/catalog-types";
import { profile, profileEmailUrl } from "@/content/profile";

export const viewport = siteViewport;
const title = `${site.name} | ${site.role}`;
const description = `${site.intro} See ${catalog.length} projects: professional team work, independent products and creative experiments.`;
export const metadata: Metadata = {
  title: { absolute: title }, description,
  alternates: { canonical: "/" },
  openGraph: { type: "website", locale: "en_US", url: "/", siteName: "Arvind Portfolio", title, description, images: [{ url: "/og-image-v5.png", width: 1200, height: 630, alt: "Engineering in motion. Arvind M, Frontend Developer and Product Builder, on a lit cable bridge at dusk with an orange car driving into the city." }] },
  twitter: { card: "summary_large_image", title, description, images: ["/og-image-v5.png"] },
};

/** Only what the list shows crosses to the browser, plus one string of searchable words. */
const indexItems: IndexItem[] = catalog.map(({ slug, title: name, category, kind, summary, role, status, year, stack, cover, links, keywords }) => ({
  slug, title: name, category, kind, summary, role, year, stack, cover, links,
  words: [name, CATEGORY_LABEL[category], kind, summary, role, stack.join(" "), keywords].join(" ").toLowerCase(),
}));

const lab = ["forest-life", "sculpt-verse", "3d-animal-world"].map(mustFind);
/** Project, words and pictures of each hoarding on the drive. */
const boards = hoardings.map(({ slug, tone, problem, part, pictures, captions }) => {
  const project = mustFind(slug);
  return { project, tone, problem, part, captions, shots: [project.cover!, ...pictures.map((n) => project.assets[n])] };
});

const toned = (tone: string) => ({ "--tone": tone }) as CSSProperties;

export default function Home() {
  return (
    <SiteShell home>
      <HomeScrollMemory />

      <Drive
        sets={boards.map(({ shots }) => shots.map(({ src, width, height }) => ({ src: encodeURI(src), width, height })))}
        stops={[
          ...[chapters.start, chapters.pylon, chapters.shop, chapters.skills].map(([chapter, label]) => ({ chapter, label })),
          ...boards.map(({ project }) => ({ chapter: project.category === "professional" ? chapters.team : chapters.own, label: project.title })),
          { chapter: chapters.today[0], label: chapters.today[1] },
        ]}
      >
        <section id="home" className="stop stop-start" aria-labelledby="hero-title" data-stop>
          <div className="stop-text">
            <p className="hero-who"><strong>{site.name}</strong><span>{site.role}</span><span>{site.place}</span></p>
            <h1 id="hero-title">Engineering <br />in&nbsp;motion</h1>
            <p className="hero-intro">{site.intro} {site.proof}</p>
            <p className="hero-actions">
              <DriveButton />
              <a className="button" href={profile.resumeUrl} target="_blank" rel="noreferrer">View résumé<span className="sr-only"> (PDF, opens in new tab)</span></a>
            </p>
            <p className="hero-links">
              <a href="#index">All projects</a>
              <a href={profile.socials.github} target="_blank" rel="noreferrer">GitHub<span className="sr-only"> (opens in new tab)</span></a>
              <a href={profile.socials.linkedin} target="_blank" rel="noreferrer">LinkedIn<span className="sr-only"> (opens in new tab)</span></a>
              <a href={profileEmailUrl}>Email</a>
            </p>
          </div>
        </section>
        {(["pylon", "shop"] as const).map((name) => (
          <section key={name} className="stop" aria-labelledby={`${name}-title`} data-stop data-side={name === "shop" ? "right" : "left"}>
            <div className="stop-text"><div className="card" style={toned(beginnings[name].tone)}>
              <header className="card-top">
                <h2 id={`${name}-title`}>{beginnings[name].title}</h2>
                <p className="card-when">{beginnings[name].period}</p>
              </header>
              <p>{beginnings[name].text}</p>
            </div></div>
          </section>
        ))}
        <section id="skills" className="stop stop-skills" aria-labelledby="skills-title" data-stop>
          <div className="stop-text"><div className="card" style={toned(beginnings.skills.tone)}>
            <header className="card-top">
              <h2 id="skills-title">{beginnings.skills.title}</h2>
              <p className="card-when">{beginnings.skills.period}</p>
            </header>
            <p>{beginnings.skills.text}</p>
            <dl className="tools">{skills.map(({ sign, tools }) => <div key={sign}><dt>{sign}</dt><dd>{tools}</dd></div>)}</dl>
            <p className="links"><Link href="/resume#skills">How I use them<ArrowRight aria-hidden="true" /></Link></p>
          </div></div>
        </section>
        {boards.map(({ project, tone, shots, problem, part, captions }, i) => (
          <section key={project.slug} id={i === 0 ? "projects" : i === 4 ? "independent" : `stop-${project.slug}`} className="stop stop-board" aria-labelledby={`stop-title-${project.slug}`} data-stop data-side={i % 2 ? "right" : "left"} data-many={shots.length > 1 ? "" : undefined} data-section={i === 0 ? "projects" : undefined}>
            {i === 0 ? <h2 className="stop-group">With teams</h2> : i === 4 ? <h2 className="stop-group">My own products</h2> : null}
            <article className="stop-text"><div className="card card-project" style={toned(tone)}>
              <header className="card-top">
                <h3 id={`stop-title-${project.slug}`}><Link href={casePath(project.slug)}>{project.title}</Link></h3>
                <p className="card-when">{project.kind}. {project.role}, {project.teamContext.toLowerCase()}.</p>
              </header>
              <dl className="why"><div><dt>The problem</dt><dd>{problem}</dd></div><div><dt>What I did</dt><dd>{part}</dd></div></dl>
              <ul className="card-stack" aria-label="Built with">{project.stack.slice(0, 3).map((tool) => <li key={tool}>{tool}</li>)}</ul>
              <ProjectLinks project={project} />
              {shots.length > 1 ? (
                <ul className="stop-turns" aria-label={`Pictures of ${project.title} on the hoarding`}>
                  {captions.map((caption, n) => <li key={caption}><button type="button" data-picture={n} aria-pressed={n === 0}><span>{caption}</span></button></li>)}
                </ul>
              ) : null}
            </div>
            <div className="stop-own">{shots.map((shot) => <Shot key={shot.src} asset={shot} title={project.title} kind={project.kind} sizes="(max-width: 860px) 100vw, 44vw" />)}</div>
            </article>
          </section>
        ))}
        <section className="stop stop-light" aria-labelledby="today-title" data-stop>
          <div className="stop-text"><div className="card" style={toned(beginnings.today.tone)}>
            <header className="card-top"><h2 id="today-title">{beginnings.today.title}</h2></header>
            <p>{beginnings.today.text}</p>
            <p className="hero-actions"><a className="button button-key" href="#index">See all {catalog.length} projects<ArrowRight aria-hidden="true" /></a><a className="button" href="#contact">Write to me</a></p>
          </div></div>
        </section>
      </Drive>

      <section id="index" className="block wrap sheet" aria-labelledby="index-title">
        <header className="block-head">
          <h2 id="index-title">All projects</h2>
          <p>Pick one to see what it does and how it was made.</p>
        </header>
        <ProjectIndex items={indexItems} groups={groups} />
      </section>

      <section id="lab" className="lab" aria-labelledby="lab-title">
        <span id="world" />
        <div className="wrap">
          <header className="block-head">
            <h2 id="lab-title">Creative lab</h2>
            <p>Where I practise pace, light and 3D. These are experiments, separate from client work.</p>
          </header>
          {lab.map((project) => (
            <article key={project.slug} className="lab-piece" data-reveal data-morph>
              <Clip slug={project.slug} asset={project.cover} title={project.title} kind={project.kind} sizes="(max-width: 860px) 100vw, 60vw" />
              <div>
                <h3><Link href={casePath(project.slug)}>{project.title}</Link></h3>
                <p>{project.summary}</p>
                <p className="stack">{project.stack.join(", ")}</p>
                <ProjectLinks project={project} />
              </div>
            </article>
          ))}
          {site.linkWorld ? <p className="lab-world">There is also a <Link href="/3d">3D world</Link> to walk through. It is optional and heavier than this page.</p> : null}
        </div>
      </section>

      <section id="about" className="block wrap about" aria-labelledby="about-title">
        <span id="resume" /><span id="certifications" />
        <img
          src={profile.portraitUrl} srcSet="/images/profile/arvind-v2-800.webp 800w, /images/profile/arvind-v2-1200.webp 1200w" sizes="(max-width: 860px) 100vw, 36vw"
          width={1328} height={1723} alt="Portrait of Arvind" loading="lazy" decoding="async"
        />
        <div>
          <h2 id="about-title">An engineer first, then a frontend developer</h2>
          <p className="about-lead">I studied mechanical engineering, then helped run a local grocery business. That is where I learned to look at how something is used before deciding how it should look.</p>
          <p className="links">
            <Link href="/journey">Full journey<ArrowRight aria-hidden="true" /></Link>
            <Link href="/certifications">Certifications<ArrowRight aria-hidden="true" /></Link>
            <a href={profile.resumeUrl} target="_blank" rel="noreferrer">Résumé<span className="sr-only"> (PDF, opens in new tab)</span><ArrowUpRight aria-hidden="true" /></a>
          </p>
          <LatestRepos />
        </div>
      </section>

      <section id="contact" className="contact" aria-labelledby="contact-title">
        <picture>
          <source media="(max-aspect-ratio: 95/100)" srcSet="/images/site/drive-lake-tall-v1.webp" />
          <img src="/images/site/drive-lake-v1.webp" srcSet="/images/site/drive-lake-v1-1200.webp 1200w, /images/site/drive-lake-v1.webp 1920w" sizes="100vw" width={1920} height={1200} alt="The lit cable bridge from the start of the drive, seen from the lake at dusk." loading="lazy" decoding="async" />
        </picture>
        <div className="wrap">
          <div>
            <h2 id="contact-title">Tell me what you are building</h2>
            <p className="contact-mail"><a href={profileEmailUrl}>mangalarapuarvind<wbr />@gmail.com</a></p>
            <p className="hero-actions">
              <Link className="button button-key" href="/contact">Write a message<ArrowRight aria-hidden="true" /></Link>
              <CopyEmail email={profile.email} />
            </p>
            <p className="hero-links">
              <a href={profile.socials.linkedin} target="_blank" rel="noreferrer">LinkedIn<span className="sr-only"> (opens in new tab)</span></a>
              <a href={profile.socials.github} target="_blank" rel="noreferrer">GitHub<span className="sr-only"> (opens in new tab)</span></a>
              <a href={profile.resumeUrl} target="_blank" rel="noreferrer">Résumé<span className="sr-only"> (PDF, opens in new tab)</span></a>
            </p>
          </div>
        </div>
        <p className="contact-name" aria-hidden="true">{site.name}</p>
      </section>
    </SiteShell>
  );
}
