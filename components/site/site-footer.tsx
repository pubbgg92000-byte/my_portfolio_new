import Link from "next/link";
import { profile, profileEmailUrl } from "@/content/profile";
import { site } from "@/content/site";
import { BuddySwitch } from "./buddy/buddy";

/** `drive` adds the credit for the car models, which only the home page shows. */
export function SiteFooter({ drive = false }: { drive?: boolean }) {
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
        <div className="footer-more">
          <nav aria-label="Profiles">
            <a href={profile.socials.github} target="_blank" rel="noreferrer">GitHub<span className="sr-only"> (opens in new tab)</span></a>
            <a href={profile.socials.linkedin} target="_blank" rel="noreferrer">LinkedIn<span className="sr-only"> (opens in new tab)</span></a>
            <a href={profileEmailUrl}>Email</a>
          </nav>
          <BuddySwitch />
        </div>
        {drive ? (
          <p className="footer-credit">
            <span>Cars on the drive: <a href="https://sketchfab.com/3d-models/bolero-9f1e594c45e24012b50992bbfeeecda0" target="_blank" rel="noreferrer">Bolero by Waseem Kadri<span className="sr-only"> (opens in new tab)</span></a> and <a href="https://sketchfab.com/3d-models/suv-car-a8cb5f05f13341af8b1cfc0958f88260" target="_blank" rel="noreferrer">Suv Car by Futurealiti<span className="sr-only"> (opens in new tab)</span></a>, both changed, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0<span className="sr-only"> (opens in new tab)</span></a>. The city is my own.</span>
          </p>
        ) : null}
      </div>
    </footer>
  );
}
