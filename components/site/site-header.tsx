"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Search } from "lucide-react";
import { OPEN_PALETTE_EVENT } from "@/components/command/command-palette";

const SECTIONS = [
  { label: "Skills", id: "skills" },
  { label: "Work", id: "projects" },
  { label: "About", id: "about" },
  { label: "Contact", id: "contact" },
] as const;

const MORE = [
  { label: "Journey", href: "/journey" },
  { label: "Certifications", href: "/certifications" },
  { label: "Current focus", href: "/focus" },
] as const;

/** The section whose top has passed the middle of the screen. Only the home page has them. */
function useActiveSection(on: boolean) {
  const [active, setActive] = useState<string>();
  useEffect(() => {
    if (!on) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const line = innerHeight * .45;
      const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
      const passed = SECTIONS.map(({ id }) => ({ id, top: (document.querySelector(`[data-section="${id}"]`) ?? document.getElementById(id))?.getBoundingClientRect().top ?? Infinity }))
        .filter(({ top }) => top < line).sort((a, b) => a.top - b.top);
      setActive(atEnd ? "contact" : passed.at(-1)?.id);
    };
    const onScroll = () => { frame ||= requestAnimationFrame(measure); };
    measure();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
    };
  }, [on]);
  return active;
}

export function SiteHeader({ home }: { home: boolean }) {
  const active = useActiveSection(home), path = usePathname();
  const here = (href: string) => path === href ? "page" as const : undefined;
  const [open, setOpen] = useState(false);
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const panel = useId();

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key !== "Escape" : header.current?.contains(event.target as Node)) return;
      setOpen(false);
      if (event instanceof KeyboardEvent) toggle.current?.focus();
    };
    const wide = matchMedia("(min-width: 861px)");
    const onWide = () => { if (wide.matches) setOpen(false); };
    addEventListener("keydown", close);
    addEventListener("pointerdown", close);
    // Tabbing past the last entry leaves the menu: the page behind it must be visible again.
    addEventListener("focusin", close);
    wide.addEventListener("change", onWide);
    return () => {
      removeEventListener("keydown", close);
      removeEventListener("pointerdown", close);
      removeEventListener("focusin", close);
      wide.removeEventListener("change", onWide);
    };
  }, [open]);

  const choose = () => { setOpen(false); toggle.current?.focus({ preventScroll: true }); };
  const search = () => { setOpen(false); dispatchEvent(new CustomEvent(OPEN_PALETTE_EVENT)); };

  return (
    <header ref={header} className="site-header">
      <div className="wrap bar">
        <Link href="/#home" className="wordmark" aria-label="Arvind M, home">Arvind<span> M</span></Link>
        <nav aria-label="Main" className="bar-nav">
          {SECTIONS.map(({ label, id }) => (
            !home && id === "contact" ? <Link key={id} href="/contact" aria-current={here("/contact")}>{label}</Link>
              : <a key={id} href={`/#${id}`} aria-current={active === id ? "location" : undefined}>{label}</a>
          ))}
        </nav>
        <div className="bar-end">
          <button type="button" className="icon-button" onClick={search} aria-label="Search the site">
            <Search aria-hidden="true" />
          </button>
          {/* The home page ends with its own contact section. Everywhere else the way is straight to the form. */}
          <Link className="bar-contact" href={home ? "/#contact" : "/contact"} aria-current={here("/contact")}>Contact</Link>
          <a className="bar-resume" href="/resume.pdf" target="_blank" rel="noreferrer">
            Résumé<ArrowUpRight aria-hidden="true" /><span className="sr-only"> (PDF, opens in new tab)</span>
          </a>
          <button ref={toggle} type="button" className="bar-menu" aria-expanded={open} aria-controls={panel} onClick={() => setOpen((is) => !is)}>
            {open ? "Close" : "Menu"}
          </button>
        </div>
      </div>
      <div id={panel} className="menu" hidden={!open}>
        <nav aria-label="Menu" className="wrap">
          {SECTIONS.map(({ label, id }) => id === "contact"
            ? <Link key={id} className="menu-main menu-contact" href={home ? "/#contact" : "/contact"} aria-current={here("/contact")} onClick={choose}>{label}</Link>
            : <a key={id} className="menu-main" href={`/#${id}`} onClick={choose}>{label}</a>)}
          <div className="menu-more">
            {MORE.map(({ label, href }) => <Link key={href} href={href} aria-current={here(href)} onClick={choose}>{label}</Link>)}
            <button type="button" onClick={search}>Search</button>
          </div>
        </nav>
      </div>
    </header>
  );
}
