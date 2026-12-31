import { projects } from "@/content/projects/projects";
import { profile } from "@/content/profile";
import { FRAMES } from "./mansion-derive";
import { PLACES, resolvePosition, type Place } from "./layout";
import { floorY } from "./mansion-rooms";
import type { WorldPanel } from "./places";

export type TourStop = {
  title: string;
  text: string;
  /** Where the visitor's camera is taken. */
  view: Place;
  /** Where ARIA stands for this stop. */
  robot: [number, number];
  /** Closer framing for portrait screens. */
  narrow?: { view?: [number, number]; robot?: [number, number] };
  panel?: WorldPanel;
};

const names = (from: number, to: number) => projects.slice(from, to).map((p) => p.title).join(", ");

const place = (id: string): Place => {
  const p = PLACES.find((x) => x.id === id);
  if (!p) throw new Error(`tour: unknown place ${id}`);
  return p;
};
/** A spot ahead of and slightly beside the camera, so ARIA stands in shot. */
const beside = (p: Place, ahead: number, side: number): [number, number] => {
  const [x, z] = p.position;
  const fl = p.floor ?? (p.upper ? floorY(1) : 0);
  const [rx, rz] = resolvePosition(x - Math.sin(p.yaw) * ahead + Math.cos(p.yaw) * side, z - Math.cos(p.yaw) * ahead - Math.sin(p.yaw) * side, 0.3, fl);
  return [rx, rz];
};
const stop = (title: string, text: string, id: string, ahead = 3.6, side = 1.3, extra: Partial<TourStop> = {}, over: Partial<Place> = {}): TourStop => {
  const view: Place = { ...place(id), ...over };
  return { title, text, view, robot: beside(view, ahead, side), narrow: { robot: beside(view, ahead, 0.5) }, ...extra };
};
/** Framed exhibit stop: the camera steps back from the viewing spot so the whole frame fits, ARIA stands beside it on the visitor's side. */
const exhibit = (title: string, text: string, id: string, room: string, index: number, back: number, extra: Partial<TourStop> = {}): TourStop => {
  const base = place(id), f = FRAMES.filter((fr) => fr.room === room)[index];
  const fl = base.floor ?? 0;
  const fx = -Math.sin(base.yaw), fz = -Math.cos(base.yaw);
  const [cx, cz] = resolvePosition(f.view[0] - fx * back, f.view[1] - fz * back, 0.45, fl);
  const view: Place = { ...base, position: [cx, cz] };
  const dwall = Math.hypot(f.x - cx, f.z - cz);
  const robot = beside(view, dwall - 1.4, f.w / 2 + 0.9);
  const narrowView: [number, number] = resolvePosition(cx - fx * 1.5, cz - fz * 1.5, 0.45, fl);
  const nv: Place = { ...view, position: narrowView };
  return { title, text, view, robot, narrow: { view: narrowView, robot: beside(nv, dwall + 1.5 - 1.0, 1.2) }, ...extra };
};

export const TOUR: TourStop[] = [
  stop("Welcome", `Hi, I’m ARIA! Arvind is a ${profile.role}. In 13 short stops you’ll see the projects, skills and career. Follow me to the mansion.`, "entrance", 8, 3.4),
  stop("The Mansion", "Columns, a pediment and a green dome: every room inside holds a part of the portfolio.", "entrance", 10, 1.8, {}, { id: "tour-front", label: "Mansion", position: [0, 21], pitch: 0.28 }),
  stop("Entrance hall", "Marble floors and the way to every wing. Doors lead west, east and ahead to the grand hall.", "museum", 3.6, 1.3),
  stop("Grand Hall", "Mirrors, chandeliers and gilded panels. Galleries open to the west and east, the rotunda lies ahead.", "hall", 4.5, 1.6),
  stop("Rotunda", "Under the green dome two staircases climb to the upper floors, where the art and experiments wait.", "rotunda", 4.5, 1.6, {}, { id: "tour-rotunda", label: "Rotunda", position: [0, -32.6], pitch: .14 }),
  exhibit("West gallery", `${names(0, 4)}. Step close to any frame and press E for the full case study.`, "gallery-w", "gallery-w1", 0, 2.2, { panel: { kind: "project", slug: projects[0].slug } }),
  exhibit("East gallery", `${names(4, 7)}: full-stack builds with live demos you can open.`, "gallery-e", "gallery-e1", 0, 2.2, { panel: { kind: "project", slug: projects[4]?.slug ?? projects[0].slug } }),
  stop("Video theatre", "A stage and a wide screen showing recent projects.", "theatre", 4, 1.5),
  stop("Art salon", "Upstairs, Van Gogh’s Two Poplars in the Alpilles hangs beside Arvind’s portrait and certifications.", "art-salon", 3.6, 1.3),
  exhibit("Timeline corridor", `From ${profile.journey[0].title.toLowerCase()} to ${profile.journey[profile.journey.length - 1].title.toLowerCase()}: four steps that shaped how Arvind builds.`, "timeline", "timeline", 1, 2.2),
  exhibit("Experiments gallery", "Smaller builds and experiments. Select one to see how it works.", "experiments", "experiments", 1, 2.2),
  stop("Skills Garden", "Behind the mansion, each pillar is a skill group. Open one to see which projects use it.", "skills", 4.5, 1.6, { panel: { kind: "skill", index: 0 } }, { id: "tour-skills", position: [0, -63.6] }),
  stop("Contact Pier", `That’s the tour! Arvind is ${profile.availability.toLowerCase()}. Let’s build something together.`, "contact", 9, 2.2, { panel: { kind: "contact" } }),
];

/** Resolve a stop for the current screen shape. */
export function framedStop(step: number, portrait: boolean): { view: Place; robot: [number, number] } {
  const { view, robot, narrow } = TOUR[step];
  if (!portrait || !narrow) return { view, robot };
  return { view: { ...view, position: narrow.view ?? view.position }, robot: narrow.robot ?? robot };
}
/** Every tour camera spot with where ARIA stands, for both screen shapes. */
export const tourViews = () => TOUR.flatMap((_, i) => [false, true].map((portrait) => {
  const { view, robot } = framedStop(i, portrait);
  return { view: view.position, robot, upper: view.upper, floor: view.floor };
}));
export const isPortrait = () => window.innerWidth < window.innerHeight;

export type TourEvent = { step: number | null };
export const setTourStep = (step: number | null) => window.dispatchEvent(new CustomEvent<TourEvent>("world:tour", { detail: { step } }));

/** Skirt the fountain when walking between the plaza and the entrance. */
export function robotRoute(from: [number, number], to: [number, number]): [number, number][] {
  if (from[1] > 38 && to[1] < 22 && to[1] > 0) return [[11,41],[11,19],to];
  if (from[1] < 22 && from[1] > 0 && to[1] > 38) return [[11,19],[11,41],to];
  return [to];
}
