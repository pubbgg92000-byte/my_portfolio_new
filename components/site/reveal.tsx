"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Lets `[data-reveal]` blocks rise a little as they come into view.
 * The page is complete without this: only blocks still below the screen are ever hidden, only after this script runs,
 * and never with reduced motion. Printing and jumping to a link show everything at once.
 */
export function Reveal() {
  const path = usePathname();
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const waiting = [...document.querySelectorAll<HTMLElement>("[data-reveal]")].filter((item) => item.getBoundingClientRect().top > innerHeight);
    const show = (item: HTMLElement) => { item.dataset.reveal = "in"; seen.unobserve(item); };
    // The area reaches far above the screen, so blocks passed by a fast jump count as seen and never leave a gap.
    const seen = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) if (isIntersecting) show(target as HTMLElement);
    }, { rootMargin: "1000000px 0px -8% 0px" });
    for (const item of waiting) { item.dataset.reveal = "wait"; seen.observe(item); }
    const all = () => waiting.forEach(show);
    addEventListener("beforeprint", all);
    return () => { all(); seen.disconnect(); removeEventListener("beforeprint", all); };
  }, [path]);
  return null;
}
