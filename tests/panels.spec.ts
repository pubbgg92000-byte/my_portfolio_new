import { expect, test } from "@playwright/test";
import { panelNeighbours, panelSeries } from "../components/world/panel-order";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

test("the info panels page through every record of their kind and come back round", () => {
  for (const kind of ["project", "experiment", "skill", "journey"] as const) {
    const series = panelSeries(kind === "project" || kind === "experiment" ? { kind, slug: "" } : { kind, index: 0 });
    expect(series.length, kind).toBeGreaterThan(1);
    const seen = new Set<string>();
    let panel = series[0].panel;
    for (let i = 0; i < series.length; i++) {
      const around = panelNeighbours(panel)!;
      expect(around.at).toBe(i);
      expect(panelNeighbours(around.next.panel)!.previous.panel).toEqual(panel);
      seen.add(JSON.stringify(panel));
      panel = around.next.panel;
    }
    expect(seen.size, kind).toBe(series.length);
    expect(panel).toEqual(series[0].panel);
  }
});

test("panels that stand alone, and records that do not exist, have no neighbours", () => {
  expect(panelNeighbours({ kind: "contact" })).toBeNull();
  expect(panelNeighbours({ kind: "project", slug: "nowhere" })).toBeNull();
});
