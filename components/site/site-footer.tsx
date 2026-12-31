import Link from "next/link";
import { profile, profileEmailUrl } from "@/content/profile";
import { site } from "@/content/site";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <p>{site.name}. {site.role}, {profile.location}.</p>
        <nav aria-label="Footer">
          <Link href="/#projects">Work</Link>
          <Link href="/journey">Journey</Link>
          <Link href="/certifications">Certifications</Link>
          <Link href="/focus">Current focus</Link>
          <Link href="/resume">Résumé</Link>
          <Link href="/contact">Contact</Link>
        </nav>
        <nav aria-label="Profiles">
          <a href={profile.socials.github} target="_blank" rel="noreferrer">GitHub<span className="sr-only"> (opens in new tab)</span></a>
          <a href={profile.socials.linkedin} target="_blank" rel="noreferrer">LinkedIn<span className="sr-only"> (opens in new tab)</span></a>
          <a href={profileEmailUrl}>Email</a>
        </nav>
      </div>
    </footer>
  );
}
