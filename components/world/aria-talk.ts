// What there is to say about the spot somebody stands on. Every word comes from the portfolio content or the registry of places.
import { experiments, projects } from "@/content/projects/projects";
import { profile } from "@/content/profile";
import { HALL, MAKER_STREET, PLACES, PROJECT_SLOTS, SHOPS, SKILLS } from "./layout";
import { DECK, OBSERVATORY } from "./observatory";
import { FRAMES, isReal, ROOMS } from "./mansion-derive";
import { floorY } from "./mansion-rooms";
import { whereabouts } from "./mansion-guide";
import { findAt, inQuarter } from "./quarter";
import type { WorldPanel } from "./places";

export type Topic = {
  id: string; title: string; text: string;
  /** What to point at. */
  at?: { x: number; y: number; z: number };
  /** Opens the full details. */
  panel?: WorldPanel;
};
/** The first sentence, so nobody has to listen to a paragraph. */
export const brief = (text: string) => { const end = text.search(/[.!?](\s|$)/); return end < 0 ? text : text.slice(0, end + 1); };
/** Shorter still, for a speech bubble: up to the first natural break. */
export function gist(text: string) {
  const first = brief(text), cut = first.slice(38).search(/,? (that|focused|including|used|with|exploring)\b/), at = cut < 0 ? first.indexOf(",", 52) : cut + 38;
  return at < 0 ? first : `${first.slice(0, at)}.`;
}
const story = (kind: "project" | "experiment", slug: string, at: Topic["at"]): Topic | null => {
  const item = (kind === "project" ? projects : experiments).find((p) => p.slug === slug);
  return item ? { id: `${kind}:${slug}`, title: item.title, text: brief(item.summary), at, panel: { kind, slug } } : null;
};

/** The picture or display in front of somebody (or whose viewing spot they stand on), on their own floor and in their own room. */
export function exhibitNear(x: number, y: number, z: number, reach = 4.6): Topic | null {
  const room = whereabouts(x, y, z)?.id;
  let best: Topic | null = null, near = reach;
  for (const f of FRAMES) {
    if (f.room !== room || Math.abs(floorY(f.floor) - y) > 1) continue;
    const d = Math.min(Math.hypot(f.x - x, f.z - z), Math.hypot(f.view[0] - x, f.view[1] - z) + reach - 2.4), at = { x: f.x, y: f.y, z: f.z }, ex = f.exhibit;
    if (d >= near) continue;
    const skill = ex.kind === "skill" ? profile.skillGroups[ex.index] : null, step = ex.kind === "journey" ? profile.journey[ex.index] : null;
    const topic: Topic | null = ex.kind === "project" || ex.kind === "experiment" ? story(ex.kind, ex.slug, at)
      : skill ? { id: `skill:${skill.title}`, title: skill.title, text: `${skill.items.slice(0, 5).join(", ")}.`, at, panel: { kind: "skill", index: (ex as { index: number }).index } }
      : step ? { id: `journey:${step.title}`, title: `${step.title}, ${step.period}`, text: step.detail, at, panel: { kind: "journey", index: (ex as { index: number }).index } }
      : ex.kind === "painting" ? { id: `art:${ex.title}`, title: ex.title, text: `Painted by ${ex.artist}.`, at }
      : ex.kind === "resume" ? { id: "resume", title: "Arvind’s résumé", text: "Read it here on the wall, or download it from the menu.", at }
      : ex.kind === "guestbook" ? { id: "guestbook", title: "The guestbook", text: "Leave a note for Arvind, if you like.", at, panel: { kind: "guestbook" } }
      : ex.kind === "contact" ? { id: "contact", title: "Get in touch", text: "Email, phone and the contact form are all here.", at, panel: { kind: "contact" } }
      : null;
    if (topic) { best = topic; near = d; }
  }
  return best;
}
/** Out of doors: hidden places first, then displays and shops, then the district. */
function outside(x: number, z: number): Topic | null {
  const find = findAt(x, z);
  if (find) return { id: `find:${find.id}`, title: find.title, text: find.text, at: { x: find.at[0], y: 1.4, z: find.at[1] } };
  const board = PROJECT_SLOTS.findIndex((s) => Math.hypot(s.x - x, s.z - z) < 9.5);
  if (board >= 0 && projects[board]) return story("project", projects[board].slug, { x: PROJECT_SLOTS[board].x, y: 2, z: PROJECT_SLOTS[board].z });
  const shop = SHOPS.findIndex((s) => Math.abs(z - MAKER_STREET.z) < 8 && Math.hypot(s.x - x, s.z - z) < 9.5);
  if (shop >= 0 && experiments[shop]) return story("experiment", experiments[shop].slug, { x: SHOPS[shop].x, y: 2.4, z: SHOPS[shop].z });
  const pillar = SKILLS.pillars.findIndex((p) => Math.hypot(p.x - x, p.z - z) < 4.5), group = profile.skillGroups[pillar];
  if (group) return { id: `skill:${group.title}`, title: group.title, text: `${group.items.slice(0, 5).join(", ")}.`, at: { x: SKILLS.pillars[pillar].x, y: 2, z: SKILLS.pillars[pillar].z }, panel: { kind: "skill", index: pillar } };
  if (inQuarter(x, z, -4)) return { id: "place:quarter", title: "Lantern Quarter", text: "Narrow alleys with a clockmaker, a bookshop, a games room and an open-air cinema." };
  const place = PLACES.filter((p) => p.floor === undefined && p.description).map((p) => ({ p, d: Math.hypot(p.position[0] - x, p.position[1] - z) })).sort((a, b) => a.d - b.d)[0];
  return place && place.d < 17 ? { id: `place:${place.p.id}`, title: place.p.label.replace(/ · .*/, ""), text: brief(`${place.p.description!.replace(/[.]$/, "")}.`) } : null;
}
export function topicAt(x: number, y: number, z: number): Topic | null {
  const room = whereabouts(x, y, z);
  // The hilltop is as high as the mansion's roof, so the roof topic also needs the position to be over the mansion.
  if (!room && Math.hypot(x - OBSERVATORY.x, z - OBSERVATORY.z) < OBSERVATORY.radius + .4) return { id: "place:observatory-inside", title: "The observatory", text: "The telescope here opens the directory of work." };
  if (!room && x > DECK.minX && x < DECK.maxX && z > DECK.minZ && z < DECK.maxZ) return { id: "place:observatory-deck", title: "The observatory deck", text: "The dome has a slit that opens at night, and turns, so the telescope inside can look at the sky." };
  const overHall = x > HALL.minX && x < HALL.maxX && z > HALL.minZ && z < HALL.maxZ;
  if (!room) return y > 20 && overHall ? { id: "place:rooftop", title: "Rooftop terrace", text: "The whole city from above the front doors." } : outside(x, z);
  const near = exhibitNear(x, y, z);
  if (near) return near;
  return { id: `room:${room.id}`, title: room.name.replace(/^Gallery \d+ · /, ""), text: room.summary ? `In this room: ${room.summary.replace(/[.]$/, "")}.` : "A quiet room to look around in." };
}

/** Rooms with work on the walls, in the order a museum guide walks them. */
export const GUIDED = FRAMES.filter((f) => f.floor === 0 && (f.exhibit.kind === "project" || f.exhibit.kind === "experiment") && isReal(ROOMS.find((r) => r.id === f.room)!));
