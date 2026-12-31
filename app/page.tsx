import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Clip } from "@/components/site/clip";
import { CopyEmail } from "@/components/site/copy-email";
import { Feature, mustFind } from "@/components/site/feature";
import { LatestRepos } from "@/components/site/github";
import { ProjectLinks } from "@/components/site/links";
import { ProjectIndex, type IndexItem } from "@/components/site/project-index";
import { sources } from "@/components/site/sources";
import { SiteShell, siteViewport } from "@/components/site/site-shell";
import { Stage } from "@/components/site/stage/stage";
import { Story } from "@/components/site/story";
import { HomeScrollMemory } from "@/components/scroll/home-scroll-memory";
import { journeyShort, layers, site, type Proof } from "@/content/site";
import { catalog } from "@/content/projects/catalog";
import { casePath, CATEGORY_LABEL } from "@/content/projects/catalog-types";
import { profile, profileEmailUrl } from "@/content/profile";

export const viewport = siteViewport;
const title = `${site.name} | ${site.role}`;
const description = `${site.intro} See ${catalog.length} projects: professional team work, independent products and creative experiments.`;
export const metadata: Metadata = {
  title: { absolute: title }, description,
  alternates: { canonical: "/" },
  openGraph: { type: "website", locale: "en_US", url: "/", siteName: "Arvind Portfolio", title, description, images: [{ url: "/og-image-v4.png", width: 1200, height: 630, alt: "Engineering in motion. Arvind M, Frontend Developer and Product Builder, beside a web page built as machined parts." }] },
  twitter: { card: "summary_large_image", title, description, images: ["/og-image-v4.png"] },
};

/** Only what the list shows crosses to the browser, plus one string of searchable words. */
const indexItems: IndexItem[] = catalog.map(({ slug, title: name, category, kind, summary, role, status, year, stack, cover, links, keywords }) => ({
  slug, title: name, category, kind, summary, role, status, year, stack, cover, links,
  words: [name, CATEGORY_LABEL[category], kind, summary, role, stack.join(" "), keywords].join(" ").toLowerCase(),
}));

const lab = ["forest-life", "sculpt-verse", "3d-animal-world"].map(mustFind);
/** Independent work only: live captures of sites Arvind designed and built alone. */
const showing = ["staffly", "pro-shoot", "interview-coach"].map(mustFind);

const evidence = ({ slug, label, url }: Proof) => slug
  ? <Link key={label} href={casePath(slug)}>{label}</Link>
  : <a key={label} href={url} target="_blank" rel="noreferrer">{label}<span className="sr-only"> (opens in new tab)</span></a>;

export default function Home() {
  return (
    <SiteShell home>
      <HomeScrollMemory />

      <Stage screens={showing.map(({ cover }) => sources(cover!).src)}>
        <section id="home" className="hero wrap" aria-labelledby="hero-title" data-stop>
          <div className="hero-text">
            <p className="hero-who"><strong>{site.name}</strong><span>{site.role}</span><span>{site.place}</span></p>
            <h1 id="hero-title">Engineering <br />in&nbsp;motion</h1>
            <p className="hero-intro">{site.intro} {site.proof}</p>
            <p className="hero-actions">
              <a className="button button-key" href="#projects" data-press>Explore my work<ArrowRight aria-hidden="true" /></a>
              <a className="button" href={profile.resumeUrl} target="_blank" rel="noreferrer">View résumé<span className="sr-only"> (PDF, opens in new tab)</span></a>
            </p>
            <p className="hero-links">
              <a href={profile.socials.github} target="_blank" rel="noreferrer">GitHub<span className="sr-only"> (opens in new tab)</span></a>
              <a href={profile.socials.linkedin} target="_blank" rel="noreferrer">LinkedIn<span className="sr-only"> (opens in new tab)</span></a>
              <a href={profileEmailUrl}>Email</a>
            </p>
          </div>
        </section>
        <section id="skills" className="layers wrap" aria-labelledby="skills-title">
          <h2 id="skills-title" className="sr-only">Skills, one layer at a time</h2>
          {layers.map(({ part, title: name, text, tools, work, alt }, i) => (
            <div key={part} className="layer" data-stop data-layer={part}>
              <img className="layer-still" src={`/images/site/build-${i + 1}-v1.webp`} width={900} height={760} alt={alt} loading="lazy" decoding="async" />
              <div>
                <h3>{name}</h3>
                <p>{text}</p>
                <p className="stack">{tools}</p>
                <p className="layer-work"><span>Seen in</span>{work.map(evidence)}</p>
              </div>
            </div>
          ))}
          <div className="layer layer-last" data-stop data-layer="screen" data-section="projects">
            <img className="layer-still" src="/images/site/build-6-v1.webp" width={900} height={760} alt="The closed object facing the front, with the Staffly dashboard on its screen." loading="lazy" decoding="async" />
            <div>
              <h3>Close it, and it is a product</h3>
              <p>Three I designed and built on my own, from the first screen to the last.</p>
              <ul className="layer-screens">
                {showing.map((project, i) => <li key={project.slug} data-screen={i}><Link href={casePath(project.slug)}>{project.title}<ArrowRight aria-hidden="true" /></Link><span>{project.kind}</span></li>)}
              </ul>
            </div>
          </div>
        </section>
      </Stage>

      <section id="projects" className="block wrap" aria-labelledby="work-title">
        <header className="block-head">
          <h2 id="work-title">Professional work</h2>
          <p>Team and client projects. I worked on the frontend; each case study says which part.</p>
        </header>
        <Story
          slug="meals-sdk-monorepo"
          text="Several meal brands, one codebase. I built client-facing screens and connected plans, subscriptions and client settings to the API, using parts the next brand could reuse."
          steps={[
            { picture: 0, title: "One brand", text: "Home, meal plans, how it works and a blog." },
            { picture: 1, title: "The same flows, a second brand", text: "Plan page and landing page. New colours and pictures, same parts underneath." },
            { picture: 2, title: "And a third", text: "Brand differences are read from client settings, not from a copy of the code." },
          ]}
        />
        <div className="trio">
          <Feature slug="apex-admin-panels" layout="half" sizes="(max-width: 860px) 100vw, 44vw" text="Dashboards for departures, purchases and payments, where every row carries dates, amounts and actions and still has to read at a glance." />
          <Feature slug="apex-design-system" layout="half" sizes="(max-width: 860px) 100vw, 44vw" text="Svelte components with documented props and controls, so separate products keep the same spacing and behaviour." />
        </div>
        <Feature slug="mivi-official-website" layout="right" sizes="(max-width: 860px) 100vw, 55vw" text="Product and campaign pages for a consumer audio brand, built to supplied designs for desktop, phone and banner sizes." />
      </section>

      <section id="independent" className="block wrap" aria-labelledby="independent-title">
        <header className="block-head">
          <h2 id="independent-title">Independent builds</h2>
          <p>Products I designed and built myself, from the interface to the database.</p>
        </header>
        <Story
          slug="staffly"
          text="HR for small companies in two portals. Administrators manage people, leave and documents. Employees check in and ask for time off."
          steps={[
            { picture: 0, title: "Find anyone", text: "Search and filters for status and department, on every record." },
            { picture: 1, title: "Know who changed what", text: "Each administrative action lands in an audit log that can be filtered by action, resource and date." },
            { picture: 2, title: "Employees get their own side", text: "Leave balances, requests and their state, without the controls that are not theirs." },
          ]}
        />
        <Feature slug="studioflow" layout="left" sizes="(max-width: 860px) 100vw, 55vw" text="An editing studio's day in one app. Editors report from a private link, and nothing reaches the customer until an admin approves it." />
        <Feature slug="interview-coach" layout="right" sizes="(max-width: 860px) 100vw, 55vw" text="Upload a résumé and practise the questions it invites. Each answer gets a score, feedback and the follow-up an interviewer would likely ask." />
      </section>

      <section id="index" className="block wrap" aria-labelledby="index-title">
        <header className="block-head">
          <h2 id="index-title">All projects</h2>
          <p>Every project on this site, with its role, status, stack and links.</p>
        </header>
        <ProjectIndex items={indexItems} />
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
          <p>Today I build web products: clear screens, parts that can be reused, and automation that removes repeated work.</p>
          <ol className="steps">
            {journeyShort.map(({ period, text }) => <li key={period}><span>{period}</span>{text}</li>)}
          </ol>
          <p className="links">
            <Link href="/journey">Full journey<ArrowRight aria-hidden="true" /></Link>
            <Link href="/certifications">Certifications<ArrowRight aria-hidden="true" /></Link>
            <a href={profile.resumeUrl} target="_blank" rel="noreferrer">Résumé<span className="sr-only"> (PDF, opens in new tab)</span><ArrowUpRight aria-hidden="true" /></a>
          </p>
          <LatestRepos />
        </div>
      </section>

      <section id="contact" className="contact" aria-labelledby="contact-title">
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
          <img
            src="/images/site/assembly-closed-v2.webp" srcSet="/images/site/assembly-closed-v2-800.webp 800w, /images/site/assembly-closed-v2-1200.webp 1200w" sizes="(max-width: 860px) 90vw, 50vw"
            width={1700} height={1530} alt="The same machined web page, now fully assembled." loading="lazy" decoding="async"
          />
        </div>
      </section>
    </SiteShell>
  );
}
