import { expect, test } from "@playwright/test";
import type { BufferGeometry } from "three";
import { buildTree } from "../components/world/env-trees";
import { PANE, PLASTER, buildQuarter } from "../components/world/quarter-build";

const values = (g: BufferGeometry, name: string) => Array.from(g.attributes[name].array as Float32Array);

for (const kind of ["oak", "pine", "palm", "shrub"] as const) test(`${kind}: every point knows how far out in the crown it is`, () => {
  const { all } = buildTree(kind, 1), rand = values(all, "aRand"), open = values(all, "aOpen");
  expect(open).toHaveLength(all.attributes.position.count);
  // Leaves are 0 to 1; bark (aRand of -1 and below) keeps the way round the limb there.
  rand.forEach((r, i) => { expect(Number.isFinite(open[i])).toBe(true); if (r >= 0) { expect(open[i]).toBeGreaterThanOrEqual(0); expect(open[i]).toBeLessThanOrEqual(1); } else expect(r).toBeLessThanOrEqual(-1); });
});

test("a phone's oak keeps to its triangles", () => {
  const triangles = (phone: boolean) => buildTree("oak", 1, phone).all.index!.count / 3;
  expect(triangles(true)).toBeLessThan(330);
  expect(triangles(false)).toBeLessThan(620);
});

test("walls and windows of the Lantern Quarter know where their edges are", () => {
  const { shell } = buildQuarter(false), kind = values(shell, "aKind"), edge = values(shell, "aEdge");
  let corners = 0, panes = 0;
  kind.forEach((k, i) => {
    const [left, right, top] = edge.slice(i * 3, i * 3 + 3);
    expect(Math.min(left, right, top)).toBeGreaterThan(-.01);
    if (k === PLASTER && Math.min(left, right) < .01) corners++;
    if (k >= PANE) { panes++; expect(left + right).toBeLessThan(9); }
  });
  expect(corners).toBeGreaterThan(100); expect(panes).toBeGreaterThan(100);
});
