"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * A project told in steps. On a large screen the pictures share one frame that stays beside the text, and each step lays
 * its picture on the pile. On a phone, or before this runs, every step simply has its own picture.
 */
export function StoryFrame({ pictures, children }: { pictures: readonly ReactNode[]; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const steps = [...root.current!.querySelectorAll<HTMLElement>("[data-step]")];
    // A step counts from the moment it crosses the middle of the screen until the next one does.
    const seen = new IntersectionObserver(() => {
      const passed = steps.filter((item) => item.getBoundingClientRect().top < innerHeight * .56).length;
      setStep(Math.max(0, passed - 1));
    }, { rootMargin: "0px 0px -44% 0px", threshold: [0, .01] });
    steps.forEach((item) => seen.observe(item));
    return () => seen.disconnect();
  }, []);
  return (
    <div ref={root} className="story-body">
      <div className="story-pane" aria-hidden="true">
        <div>{pictures.map((picture, i) => <span key={i} data-place={i > step ? "next" : i === step ? "now" : "under"} style={{ "--depth": Math.max(0, step - i) } as React.CSSProperties}>{picture}</span>)}</div>
      </div>
      <div className="story-steps">{children}</div>
    </div>
  );
}
