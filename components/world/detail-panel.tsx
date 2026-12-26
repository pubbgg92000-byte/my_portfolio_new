import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { experiments, projects } from "@/content/projects/projects";
import { responsiveImage } from "@/lib/responsive-image";
import { DemoVideo, LiveDemoCanvas } from "./demo-media";
import { profile, profileEmailUrl } from "@/content/profile";
import { Guestbook } from "./guestbook";
import { museumObject, type ObjectKey } from "./mansion-objects";
import { ObjectViewer } from "./object-viewer";
import { panelNeighbours, panelSeries } from "./panel-order";
import { openWorldPanel, type WorldPanel } from "./places";
import styles from "./world.module.css";

const normalise = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
/** Loose match so "Next.js" finds "Next.js 14" and "Tailwind CSS" finds "Tailwind". */
const uses = (technologies: string[], skill: string) => {
  const target = normalise(skill);
  return technologies.some((tech) => {
    const value = normalise(tech);
    return value === target || (Math.min(value.length, target.length) >= 4 && (value.includes(target) || target.includes(value)));
  });
};

const openProject = (slug: string) => openWorldPanel({ kind: "project", slug });

function ProjectChips({ slugs, empty }: { slugs: string[]; empty: string }) {
  if (!slugs.length) return <span className={styles.muted}>{empty}</span>;
  return (
    <span className={styles.chips}>
      {slugs.map((slug) => {
        const project = projects.find((p) => p.slug === slug);
        return project ? <button key={slug} type="button" onClick={() => openProject(slug)}>{project.title}</button> : null;
      })}
    </span>
  );
}

type Shot = { src: string; alt: string; caption?: string };
/** The pictures of a record: one large, the others a tap away. A film or live demo, when there is one, comes first. */
function Stage({ film, shots }: { film?: ReactNode; shots: Shot[] }) {
  const [at, setAt] = useState(0);
  const count = shots.length + (film ? 1 : 0);
  if (!count) return null;
  const shot = film ? shots[at - 1] : shots[at];
  const step = (by: number) => setAt((at + by + count) % count);
  return (
    <section className={styles.stage} aria-label="Pictures">
      {shot ? (
        <figure className={styles.stageShot}>
          <img key={shot.src} {...responsiveImage(shot.src)} alt={shot.alt} width={960} height={540} sizes="(max-width: 1000px) 100vw, 760px" />
          {shot.caption ? <figcaption>{shot.caption}</figcaption> : null}
        </figure>
      ) : film}
      {count > 1 ? (
        <div className={styles.thumbs}>
          <button type="button" className={styles.thumbStep} onClick={() => step(-1)} aria-label="Previous picture">‹</button>
          <div>
            {film ? <button type="button" aria-pressed={at === 0} onClick={() => setAt(0)} aria-label="Show the demo">▶</button> : null}
            {shots.map((s, i) => {
              const index = film ? i + 1 : i;
              return <button key={s.src} type="button" aria-pressed={at === index} onClick={() => setAt(index)} aria-label={`Show picture: ${s.alt}`}><img {...responsiveImage(s.src)} alt="" loading="lazy" decoding="async" width={96} height={60} sizes="96px" /></button>;
            })}
          </div>
          <button type="button" className={styles.thumbStep} onClick={() => step(1)} aria-label="Next picture">›</button>
        </div>
      ) : null}
    </section>
  );
}

/** What a record is built with. Tapping one shows where else it is used. */
function TechChips({ technologies, slug }: { technologies: string[]; slug: string }) {
  const [picked, setPicked] = useState<string | null>(null);
  const others = picked ? {
    work: projects.filter((p) => p.slug !== slug && uses(p.technologies, picked)),
    tries: experiments.filter((e) => e.slug !== slug && uses(e.technologies, picked)),
  } : null;
  return (
    <>
      <span className={styles.chips}>{technologies.map((t) => <button key={t} type="button" aria-pressed={picked === t} onClick={() => setPicked(picked === t ? null : t)}>{t}</button>)}</span>
      <div className={styles.usedIn} role="status">
        {!others ? <p>Tap a technology to see where else I used it.</p> : others.work.length + others.tries.length ? <>
          <p><b>{picked}</b> is also used in</p>
          <span className={styles.chips}>
            {others.work.map((p) => <button key={p.slug} type="button" onClick={() => openProject(p.slug)}>{p.title} →</button>)}
            {others.tries.map((e) => <button key={e.slug} type="button" onClick={() => openWorldPanel({ kind: "experiment", slug: e.slug })}>{e.title} →</button>)}
          </span>
        </> : <p><b>{picked}</b> is used only here.</p>}
      </div>
    </>
  );
}

function ProjectCase({ slug }: { slug: string }) {
  const project = projects.find((p) => p.slug === slug);
  if (!project) return null;
  // Both lists describe the same work: one is enough here, the case study has everything.
  const doneList = project.detail?.responsibilities ?? project.contributions ?? [];
  const cover = project.image && !project.demo && !project.gallery?.some((shot) => shot.src === project.image!.src) ? [project.image] : [];
  const shots: Shot[] = [...cover, ...(project.gallery ?? [])];
  return (
    <article className={styles.detail}>
      <div className={styles.split}>
        <Stage film={project.demo ? <DemoVideo demo={project.demo} title={project.title} /> : undefined} shots={shots} />
        <div>
          <small>{project.category} · {project.year} · {project.status}</small>
          <h2>{project.title}</h2>
          <p className={styles.lead}>{project.summary}</p>
          <div className={styles.detailLinks}>
            <Link href={`/projects/${project.slug}`}>Open full case study</Link>
            {project.liveUrl ? <a href={project.liveUrl} target="_blank" rel="noreferrer">Live site</a> : null}
            {project.githubUrl ? <a href={project.githubUrl} target="_blank" rel="noreferrer">Source code</a> : null}
          </div>
          {project.detail?.intro ? <><h3>Overview</h3><p>{project.detail.intro}</p></> : null}
          {doneList.length ? <><h3>What I did</h3><ul className={styles.doneList}>{doneList.map((item) => <li key={item}>{item}</li>)}</ul></> : null}
          {project.detail?.outcome ? <><h3>Outcome</h3><p className={styles.outcome}>{project.detail.outcome}</p></> : null}
          <h3>Built with</h3>
          <TechChips technologies={project.technologies} slug={project.slug} />
        </div>
      </div>
    </article>
  );
}

/** The whole series as tabs, so any group or step is one tap away. */
function SeriesTabs({ detail, label, notes }: { detail: Extract<WorldPanel, { index: number }>; label: string; notes: string[] }) {
  return (
    <nav className={styles.seriesTabs} aria-label={label}>
      {panelSeries(detail).map(({ title, panel }, i) => (
        <button key={title} type="button" aria-current={i === detail.index ? "step" : undefined} onClick={() => openWorldPanel(panel)}><small>{notes[i]}</small><b>{title}</b></button>
      ))}
    </nav>
  );
}

function SkillGroup({ index }: { index: number }) {
  const group = profile.skillGroups[index];
  if (!group) return null;
  const rows = group.items.map((skill) => ({
    skill,
    projects: projects.filter((p) => uses(p.technologies, skill)).map((p) => p.slug),
    experiments: experiments.filter((e) => uses(e.technologies, skill)),
  }));
  const proven = rows.filter((row) => row.projects.length || row.experiments.length).length;
  return (
    <article className={styles.detail}>
      <small>SKILLS GARDEN · {index + 1} of {profile.skillGroups.length}</small>
      <h2>{group.title}</h2>
      <p className={styles.lead}>{proven} of {group.items.length} skills in this group show up in my projects or experiments. Tap a project or an experiment (dashed) to open it.</p>
      <SeriesTabs detail={{ kind: "skill", index }} label="Skill groups" notes={profile.skillGroups.map((g) => `${g.items.length} skills`)} />
      <table className={styles.skillTable}>
        <thead><tr><th>Skill</th><th>Where it’s used</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.skill}>
              <th>{row.skill}</th>
              <td>
                {row.projects.length || !row.experiments.length ? <ProjectChips slugs={row.projects} empty="Not tagged on a listed project yet." /> : null}
                {row.experiments.length ? <span className={`${styles.chips} ${styles.tries}`}>{row.experiments.map((e) => <button key={e.slug} type="button" onClick={() => openWorldPanel({ kind: "experiment", slug: e.slug })}>{e.title}</button>)}</span> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </article>
  );
}

function JourneyStep({ index }: { index: number }) {
  const step = profile.journey[index];
  if (!step) return null;
  const [from, to] = step.period.split(/[–-]/).map((part) => (/now/i.test(part) ? new Date().getFullYear() : Number(part)));
  const built = projects.filter((p) => { const year = Number(p.year.slice(0, 4)); return year >= from && year <= to; }).map((p) => p.slug);
  return (
    <article className={`${styles.detail} ${styles.centred}`}>
      <small>JOURNEY WALK · {step.period}</small>
      <h2>{step.title}</h2>
      <p className={styles.lead}>{step.detail}</p>
      <SeriesTabs detail={{ kind: "journey", index }} label="Steps of the journey" notes={profile.journey.map((s) => s.period)} />
      <h3>Projects from this period</h3>
      <ProjectChips slugs={built} empty="No portfolio projects listed for this period." />
      {index === profile.journey.length - 1 ? (
        <>
          <h3>Certifications</h3>
          <span className={styles.chips}>{profile.certifications.map((c) => <i key={c}>{c}</i>)}</span>
        </>
      ) : null}
    </article>
  );
}

function Experiment({ slug }: { slug: string }) {
  const experiment = experiments.find((e) => e.slug === slug);
  if (!experiment) return null;
  const film = experiment.live ? <LiveDemoCanvas demo={experiment.live} title={experiment.title} /> : experiment.demo ? <DemoVideo demo={experiment.demo} title={experiment.title} /> : undefined;
  return (
    <article className={styles.detail}>
      <div className={styles.split}>
        <Stage film={film} shots={!film && experiment.image ? [experiment.image] : []} />
        <div>
          <small>EXPERIMENT · {experiment.category}</small>
          <h2>{experiment.title}</h2>
          <p className={styles.lead}>{experiment.summary}</p>
          <div className={styles.detailLinks}>
            {experiment.liveUrl ? <a href={experiment.liveUrl} target="_blank" rel="noreferrer">Live demo</a> : null}
            {experiment.githubUrl ? <a href={experiment.githubUrl} target="_blank" rel="noreferrer">Source code</a> : null}
          </div>
          <h3>Built with</h3>
          <TechChips technologies={experiment.technologies} slug={experiment.slug} />
        </div>
      </div>
    </article>
  );
}

/** Mail links do nothing for people who read mail in the browser. */
function CopyEmail() {
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(profile.email); setCopied(true); } catch { /* the address is on screen to select by hand */ } };
  return <button type="button" className={styles.copy} onClick={copy}><span role="status">{copied ? "Email copied" : "Copy email"}</span></button>;
}

function Contact() {
  return (
    <article className={`${styles.detail} ${styles.centred}`}>
      <small>CONTACT PIER</small>
      <h2>Let’s build something.</h2>
      <p className={styles.lead}>{profile.availability}. Based in {profile.location}.</p>
      <p>{profile.summary}</p>
      <div className={styles.detailLinks}>
        <a href={profileEmailUrl}>{profile.email}</a>
        <CopyEmail />
        <a href={profile.resumeUrl} download>Download résumé</a>
        <a href={profile.socials.github} target="_blank" rel="noreferrer">GitHub</a>
        <a href={profile.socials.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
      </div>
    </article>
  );
}

function MuseumPiece({ object }: { object: ObjectKey }) {
  const { title, theme, story, skill, journey, projects: work = [], experiments: tries = [], credit } = museumObject(object);
  const group = skill === undefined ? null : profile.skillGroups[skill];
  return (
    <article className={styles.detail}>
      <ObjectViewer object={object} />
      <small>{theme}</small>
      <h2>{title}</h2>
      <p className={styles.lead}>{story}</p>
      {work.length || tries.length ? <>
        <h3>See the work</h3>
        <span className={styles.chips}>
          {work.map((slug) => { const p = projects.find((q) => q.slug === slug); return p ? <button key={slug} type="button" onClick={() => openProject(slug)}>{p.title}</button> : null; })}
          {tries.map((slug) => { const e = experiments.find((q) => q.slug === slug); return e ? <button key={slug} type="button" onClick={() => openWorldPanel({ kind: "experiment", slug })}>{e.title}</button> : null; })}
        </span>
      </> : null}
      {journey ? <>
        <h3>The steps</h3>
        <span className={styles.chips}>{profile.journey.map((step, index) => <button key={step.title} type="button" onClick={() => openWorldPanel({ kind: "journey", index })}>{step.period} · {step.title}</button>)}</span>
      </> : null}
      {group ? <>
        <h3>Skills in this group</h3>
        <span className={styles.chips}>{group.items.map((item) => <i key={item}>{item}</i>)}</span>
        <div className={styles.detailLinks}><button type="button" onClick={() => openWorldPanel({ kind: "skill", index: skill! })}>Where each skill is used</button></div>
      </> : null}
      <p className={styles.muted}>3D object: <a href={credit.source} target="_blank" rel="noreferrer">{credit.name}</a> by {credit.author}, Poly Haven (CC0).</p>
    </article>
  );
}

/** Detail sheet for anything clicked (or approached and opened with E) in the world. */
export function DetailPanel({ detail }: { detail: WorldPanel }) {
  const top = useRef<HTMLDivElement>(null);
  const around = panelNeighbours(detail);
  const latest = useRef(around);
  latest.current = around;
  // Another record starts at its top, not where the last one was left.
  useEffect(() => { top.current?.closest("[role=dialog]")?.scrollTo({ top: 0 }); }, [detail]);
  useEffect(() => {
    const turn = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
      // Arrows belong to a text field or a film while it has the focus.
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, video, canvas")) return;
      const to = event.key === "ArrowLeft" ? latest.current?.previous : latest.current?.next;
      if (!to) return;
      event.preventDefault();
      openWorldPanel(to.panel);
    };
    window.addEventListener("keydown", turn);
    return () => window.removeEventListener("keydown", turn);
  }, []);
  return (
    <div ref={top} className={styles.detailPage}>
      <Detail detail={detail} />
      {around ? (
        <nav className={styles.pager} aria-label="More like this">
          <button type="button" onClick={() => openWorldPanel(around.previous.panel)} aria-label={`Previous: ${around.previous.title}`}><kbd>←</kbd><span>{around.previous.title}</span></button>
          <b>{around.at + 1} / {around.count}</b>
          <button type="button" onClick={() => openWorldPanel(around.next.panel)} aria-label={`Next: ${around.next.title}`}><span>{around.next.title}</span><kbd>→</kbd></button>
        </nav>
      ) : null}
    </div>
  );
}

function Detail({ detail }: { detail: WorldPanel }) {
  switch (detail.kind) {
    case "project": return <ProjectCase key={detail.slug} slug={detail.slug} />;
    case "experiment": return <Experiment key={detail.slug} slug={detail.slug} />;
    case "skill": return <SkillGroup index={detail.index} />;
    case "journey": return <JourneyStep index={detail.index} />;
    case "object": return <MuseumPiece key={detail.object} object={detail.object} />;
    case "contact": return <Contact />;
    case "guestbook":
      return (
        <article className={`${styles.detail} ${styles.centred}`}>
          <small>GUESTBOOK LOUNGE</small>
          <h2>Leave a note.</h2>
          <p className={styles.lead}>Say hello, or tell Arvind what you liked.</p>
          <Guestbook />
        </article>
      );
  }
}
