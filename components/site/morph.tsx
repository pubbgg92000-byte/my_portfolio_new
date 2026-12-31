"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

const NAME = "study-picture";

/**
 * Opening a case study lets its picture grow out of the one that was clicked. Uses the browser's own view transitions;
 * where they are missing, or motion is unwelcome, links work as they always do.
 */
export function Morph() {
  const router = useRouter(), path = usePathname();
  const arrived = useRef<(() => void) | null>(null);
  useEffect(() => { arrived.current?.(); arrived.current = null; }, [path]);

  useEffect(() => {
    if (!("startViewTransition" in document)) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest?.<HTMLAnchorElement>('a[href^="/projects/"]');
      if (!link || link.target || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const from = link.closest("[data-morph]")?.querySelector<HTMLElement>('[data-place="now"] img, [data-morph-picture] img, .clip img');
      const box = from?.getBoundingClientRect();
      if (!from || !box || !box.width || box.bottom < 0 || box.top > innerHeight) return;
      event.preventDefault();
      from.style.viewTransitionName = NAME;
      const change = document.startViewTransition(() => new Promise<void>((done) => {
        // The page is frozen while this waits, so it never waits long.
        const timer = setTimeout(done, 400);
        arrived.current = () => { clearTimeout(timer); done(); };
        router.push(link.getAttribute("href")!);
      }));
      const clean = () => { from.style.viewTransitionName = ""; };
      change.finished.then(clean, clean);
      change.ready.catch(() => {});
    };
    // Asked for a moment before the click, so the wait inside the transition is short.
    const onDown = (event: Event) => { const link = (event.target as Element).closest?.('a[href^="/projects/"]'); if (link) router.prefetch(link.getAttribute("href")!); };
    document.addEventListener("click", onClick, true);
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => { document.removeEventListener("click", onClick, true); document.removeEventListener("pointerdown", onDown); };
  }, [router]);
  return null;
}
