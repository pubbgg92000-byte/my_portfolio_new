import Link from "next/link";
import { experiments, projects } from "@/content/projects/projects";
import { responsiveImage } from "@/lib/responsive-image";
import { profile, profileEmailUrl } from "@/content/profile";
import { Guestbook } from "./guestbook";
import styles from "./world.module.css";

const ordered = [...projects].sort((a, b) => (a.studio?.order ?? 99) - (b.studio?.order ?? 99));

/** Plain HTML version of the whole portfolio: no-WebGL fallback and in-world "Directory" panel. */
export function Directory({ standalone = false }: { standalone?: boolean }) {
  return (
    <div className={standalone ? styles.directoryPage : styles.directory}>
      {standalone ? (
        <header className={styles.directoryTop}>
          <span className={styles.museumName}>{profile.shortName} <small>Portfolio Mansion</small></span>
          <Link href="/">Classic portfolio ↗</Link>
        </header>
      ) : null}
      <section className={styles.dirHero}>
        {standalone && (
          <svg className={styles.elevation} viewBox="0 0 440 246" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <circle cx="220" cy="114" r="106" fill="#edd7a8" stroke="none" />
            <path d="M24 215V94H416V215Z M18 94H422V86H18Z M24 151H416 M24 156H416" fill="#fffcf4" />
            {[42, 76, 110, 310, 344, 378].map(x => (
              <g key={x} transform={`translate(${x} 0)`} fill="#c2d5cc">
                <path d="M0 140V116a10 10 0 0 1 20 0V140Z M0 204V176a10 10 0 0 1 20 0V204Z" />
                <path d="M10 106V140 M10 166V204 M0 117H20 M0 177H20" />
              </g>
            ))}
            <path d="M146 215V82H294V215Z M136 82L220 35L304 82V90H136Z M154 77L220 43L286 77Z" fill="#fffcf4" />
            <circle cx="220" cy="64" r="8" />
            <path d="M200 215V161a20 20 0 0 1 40 0V215Z" fill="currentColor" />
            {[151,181,249,279].map(x => (
              <path key={x} transform={`translate(${x} 90)`} d="M-4 0H14V7H11V117H14V125H-4V117H-1V7H-4Z M4 9V114" fill="#fffcf4" />
            ))}
            <path d="M12 215H428 M130 220H310 M122 225H318 M2 230H438" />
          </svg>
        )}
        <p>{profile.role} · {profile.location}</p>
        <h1>Building interfaces<br /> <em>with intelligence.</em></h1>
        <span>{profile.summary}</span>
        <div className={styles.dirActions}>
          <a href="#work">Explore my work</a>
          <a href="/3d/walk">Walk the 3D museum</a>
          <a href={profile.resumeUrl} download>Download résumé</a>
          <Link href="/contact">Contact</Link>
        </div>
      </section>

      <nav className={styles.collectionIndex} aria-label="Museum directory">
        <a href="#work">Projects ({projects.length})</a>
        <a href="#experiments">Experiments ({experiments.length})</a>
        <a href="#tools">Skills</a>
        <a href="#journey">Journey</a>
        <a href="#guestbook">Guestbook</a>
        <a href="#about">About</a>
      </nav>
      <section id="work" className={styles.dirSection}>
        <h2>Selected work</h2>
        <ul className={styles.dirGrid}>
          {ordered.map((project) => (
            <li key={project.slug}>
              {project.image ? <img {...responsiveImage(project.image.src)} loading="lazy" decoding="async" alt={project.image.alt} width={640} height={360} sizes="(max-width: 760px) 100vw, 320px" /> : null}
              <small>{project.category} · {project.year}</small>
              <h3>{project.title}</h3>
              <p>{project.summary}</p>
              <div className={styles.exhibitLinks}>
                <Link href={`/projects/${project.slug}`} aria-label={`View ${project.title} case study`}>Case study →</Link>
                {project.liveUrl && <a href={project.liveUrl} aria-label={`Visit ${project.title}`}>Live site ↗</a>}
                {project.githubUrl && <a href={project.githubUrl} aria-label={`${project.title} source code`}>Source ↗</a>}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section id="experiments" className={styles.dirSection}>
        <h2>Experiments</h2>
        <ul className={styles.dirList}>
          {experiments.map((experiment) => (
            <li key={experiment.slug}>
              <strong>{experiment.title}</strong> — {experiment.summary}{" "}
              {experiment.githubUrl ? <a aria-label={`${experiment.title} source code`} href={experiment.githubUrl} target="_blank" rel="noreferrer">Source</a> : null}
              {experiment.githubUrl && experiment.liveUrl ? " · " : null}
              {experiment.liveUrl ? <a aria-label={`Visit ${experiment.title}`} href={experiment.liveUrl} target="_blank" rel="noreferrer">Live</a> : null}
            </li>
          ))}
        </ul>
      </section>

      <section id="tools" className={styles.dirSection}>
        <h2>Tools arranged by what they help me ship.</h2>
        <div className={styles.dirSkills}>
          {profile.skillGroups.map((group) => (
            <div key={group.title}><h3>{group.title}</h3><p>{group.items.join(" · ")}</p></div>
          ))}
        </div>
      </section>

      <section id="journey" className={styles.dirSection}>
        <h2>Journey</h2>
        <ol className={styles.dirTimeline}>
          {profile.journey.map((step) => (
            <li key={step.period}><small>{step.period}</small><strong>{step.title}</strong><p>{step.detail}</p></li>
          ))}
        </ol>
      </section>

      <section className={styles.dirSection}>
        <h2>Certifications and training</h2>
        <ul className={styles.dirList}>{profile.certifications.map(item => <li key={item}>{item}</li>)}</ul>
        <Link href="/certifications">View credentials →</Link>
      </section>

      <section id="guestbook" className={styles.dirSection}>
        <h2>Guestbook</h2>
        <Guestbook />
      </section>

      <section id="about" className={styles.dirSection}>
        <img {...responsiveImage(profile.portraitUrl)} sizes="96px" loading="lazy" decoding="async" alt={profile.name} width={96} height={96} className={styles.portrait} />
        <h2>{profile.name}</h2>
        <p>{profile.availability}</p>
        <div className={styles.dirActions}>
          <a href={profileEmailUrl}>{profile.email}</a>
          <a href={profile.socials.github} target="_blank" rel="noreferrer">GitHub</a>
          <a href={profile.socials.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
        </div>
      </section>
    </div>
  );
}
