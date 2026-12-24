/** Optional extras: seven hidden brass stars, a key code and the cats. The stars sit near real work and link to it. */
import { useSyncExternalStore } from "react";
import { experiments, projects } from "@/content/projects/projects";
import { profile } from "@/content/profile";
import { floorY } from "./mansion-rooms";
import { CELEBRATE_EVENT } from "./mission";
import type { WorldPanel } from "./places";

export type Star = { id: string; x: number; z: number; /** Height of the floor it floats above. */ floor: number; hint: string; panel: WorldPanel };

const project = (i: number): WorldPanel => ({ kind: "project", slug: projects[i % projects.length].slug });
export const STARS: Star[] = [
  { id: "theatre", x: 46.9, z: -22.9, floor: floorY(0), hint: "In a corner of the Video Theatre", panel: project(0) },
  { id: "conservatory", x: -46.9, z: -48.9, floor: floorY(0), hint: "In the far corner of the Conservatory", panel: { kind: "skill", index: 0 } },
  { id: "ai-tools", x: 22.9, z: -48.9, floor: floorY(1), hint: "Upstairs, in the AI Tools Room", panel: { kind: "experiment", slug: experiments[0].slug } },
  { id: "bedroom", x: -22.9, z: -7.1, floor: floorY(2), hint: "On the top floor, in the Master Bedroom", panel: project(2) },
  { id: "journey", x: -80, z: -83.2, floor: 0, hint: "Behind a board on the Journey Walk", panel: { kind: "journey", index: profile.journey.length - 1 } },
  { id: "lighthouse", x: 145, z: 181, floor: 0, hint: "Around the back of the lighthouse", panel: project(4) },
  { id: "grove", x: -86, z: 86, floor: 0, hint: "Among the trees behind the Sculpture Grove", panel: project(6) },
];

/** What a star's link leads to, by its real title. */
export function panelTitle(panel: WorldPanel) {
  if (panel.kind === "project") return projects.find((p) => p.slug === panel.slug)?.title ?? "project";
  if (panel.kind === "experiment") return experiments.find((e) => e.slug === panel.slug)?.title ?? "experiment";
  if (panel.kind === "skill") return `${profile.skillGroups[panel.index].title} skills`;
  if (panel.kind === "journey") return profile.journey[panel.index].title;
  return "details";
}

export const TOAST_EVENT = "world:toast";
export type Toast = { title: string; text: string; panel?: WorldPanel; sound?: "star" | "purr" };
export const toast = (detail: Toast) => { if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<Toast>(TOAST_EVENT, { detail })); };
const fireworks = () => { if (typeof window !== "undefined") window.dispatchEvent(new Event(CELEBRATE_EVENT)); };

const KEY = "world-stars";
const none: string[] = [];
let found = none, loaded = false;
const listeners = new Set<() => void>();
function read() {
  if (loaded || typeof window === "undefined") return found;
  loaded = true;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (Array.isArray(saved)) found = STARS.map((s) => s.id).filter((id) => saved.includes(id));
  } catch { /* storage may be blocked */ }
  return found;
}
function write(next: string[]) {
  found = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage may be blocked */ }
  listeners.forEach((l) => l());
}

export const stars = {
  found: read,
  all: () => read().length === STARS.length,
  collect(star: Star) {
    if (read().includes(star.id)) return;
    write([...found, star.id]);
    const left = STARS.length - found.length;
    toast({
      title: `Brass star ${found.length} of ${STARS.length}`,
      text: left ? `${left} more ${left === 1 ? "is" : "are"} hidden on the island. The menu has hints.` : "You found them all. Fireworks outside, and the car is now gold.",
      panel: star.panel, sound: "star",
    });
    if (!left) fireworks();
  },
  /** From the menu: where the next star is, or the fireworks again. */
  hint() {
    const next = STARS.find((s) => !read().includes(s.id));
    if (next) return toast({ title: `Stars: ${found.length} of ${STARS.length}`, text: `${next.hint}.` });
    toast({ title: "All stars found", text: "Fireworks outside!" });
    fireworks();
  },
  reset: () => write(none),
};
export const useStars = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, read, () => none);

export const CODE = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "KeyB", "KeyA"];
/** Feeds key codes to the arcade code; true when it has just been completed. */
export function codeWatcher() {
  let last: string[] = [];
  return (code: string) => {
    last = [...last, code].slice(-CODE.length);
    const done = last.join() === CODE.join();
    if (done) last = [];
    return done;
  };
}
export const enterCode = () => { toast({ title: "Old habits", text: "Fireworks outside!", sound: "star" }); fireworks(); };
