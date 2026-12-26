import { experiments, projects } from "@/content/projects/projects";
import { profile } from "@/content/profile";
import type { WorldPanel } from "./places";

export type PanelStop = { title: string; panel: WorldPanel };

/** Everything of the same kind as this panel, in the order the visitor pages through it. */
export function panelSeries(detail: WorldPanel): PanelStop[] {
  switch (detail.kind) {
    case "project": return projects.map((p) => ({ title: p.title, panel: { kind: "project", slug: p.slug } }));
    case "experiment": return experiments.map((e) => ({ title: e.title, panel: { kind: "experiment", slug: e.slug } }));
    case "skill": return profile.skillGroups.map((g, index) => ({ title: g.title, panel: { kind: "skill", index } }));
    case "journey": return profile.journey.map((s, index) => ({ title: s.title, panel: { kind: "journey", index } }));
    default: return [];
  }
}

/** The panels on either side of this one. The series goes round, so there is always a next one. */
export function panelNeighbours(detail: WorldPanel) {
  const series = panelSeries(detail);
  const at = series.findIndex(({ panel }) => ("slug" in panel && "slug" in detail ? panel.slug === detail.slug : "index" in panel && "index" in detail && panel.index === detail.index));
  if (at < 0 || series.length < 2) return null;
  return { at, count: series.length, previous: series[(at + series.length - 1) % series.length], next: series[(at + 1) % series.length] };
}
