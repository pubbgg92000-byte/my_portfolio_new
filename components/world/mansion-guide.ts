/** What each room holds, in words. Door signs, the floor guides and the HUD label all read this, so they always match the registry. */
import { experiments, projects } from "@/content/projects/projects";
import { FRAMES, isReal, roomAt, ROOMS } from "./mansion-derive";
import { floorY, type Room, STOREY } from "./mansion-rooms";

export const FLOOR_NAMES = ["Ground floor", "First floor", "Second floor", "Third floor"];

const count = (n: number, one: string, many = `${one}s`) => (n ? `${n} ${n === 1 ? one : many}` : "");

/** The portfolio content of a room ("Staffly · Sculpt Verse", "5 skill groups · 1 object"), or null when it is only furnished. `brief` counts projects instead of naming them. */
export function roomWork(room: Room, brief = false): string | null {
  const of = (kind: string) => (room.exhibits ?? []).filter((e) => e.kind === kind);
  const titles = of("project").flatMap((e) => (e.kind === "project" ? projects.find((p) => p.slug === e.slug)?.title ?? [] : []));
  const parts = [
    brief || titles.length > 2 ? count(titles.length, "project") : titles.join(" · "),
    count(of("experiment").filter((e) => e.kind === "experiment" && experiments.some((x) => x.slug === e.slug)).length, "experiment"),
    count(of("skill").length, "skill group"),
    count(of("journey").length, "career stop"),
    of("resume").length ? "Résumé" : "",
    of("screen").length ? "Project recordings" : "",
    of("guestbook").length ? "Leave a note" : "",
    of("contact").length ? "Contact" : "",
    count(room.pedestals?.length ?? 0, "object to inspect", "objects to inspect"),
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

/** One line for a sign or label. `blurb` in the registry wins; furnished rooms fall back to their paintings. */
export function roomSummary(room: Room): string | null {
  if (room.blurb) return room.blurb;
  if (room.empty) return "Space for new work";
  const art = (room.exhibits ?? []).filter((e) => e.kind === "painting" || e.kind === "model").length;
  return roomWork(room) ?? (count(art, "painting") || null);
}

/** Rooms with portfolio content on each storey, then the rest by name. Used by the floor guide boards. */
export const FLOOR_GUIDE = [...new Set(ROOMS.map((r) => r.floor))].sort().map((floor) => {
  const rooms = ROOMS.filter((r) => r.floor === floor && isReal(r) && !r.empty && r.theme !== "rotunda");
  return {
    floor,
    work: rooms.flatMap((r) => { const work = roomWork(r, true); return work ? [{ name: r.name, work }] : []; }),
    other: rooms.filter((r) => !roomWork(r)).map((r) => r.name),
  };
});

export const GUIDES = FRAMES.filter((f) => f.exhibit.kind === "guide");

export type Whereabouts = { id: string; name: string; floor: number; summary: string | null };

/** The room, landing or terrace around a point (y is the height of the feet), or null outdoors. */
export function whereabouts(x: number, y: number, z: number): Whereabouts | null {
  const floor = Math.max(0, Math.round((y - floorY(0)) / STOREY));
  const within = (r: Room) => { const [x0, z0, x1, z1] = r.bounds; return x >= x0 && x <= x1 && z >= z0 && z <= z1; };
  // Landings and the terrace have no walls of their own, so the plain room lookup leaves them out.
  const at = ROOMS.find((r) => r.open && r.floor === floor && Math.abs(y - floorY(floor)) < 0.6 && within(r)) ?? roomAt(x, z, y);
  return at ? { id: at.id, name: at.name, floor, summary: roomSummary(at) } : null;
}
