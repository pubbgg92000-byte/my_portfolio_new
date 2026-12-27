import { expect, test } from "@playwright/test";
import { birdBody } from "../components/world/bird-shape";
import { clear, Flock, plans, type Threat } from "../components/world/flock";
import { FESTIVE_TREE, groundHeight } from "../components/world/layout";

test.beforeEach(({}, info) => { test.skip(info.project.name !== "desktop", "Pure maths; once is enough."); });

const NOBODY: Threat[] = [];
const run = (f: Flock, seconds: number, threats: readonly Threat[] = NOBODY, night = false, each?: () => void) => { for (let t = 0; t < seconds; t += 1 / 30) { f.tick(1 / 30, threats, night); each?.(); } };
const [pigeons, gulls, starlings] = plans(false);

test("every bird has a place to stand on every site, clear of walls and of the next bird", () => {
  for (const phone of [false, true]) for (const plan of plans(phone)) for (const site of plan.sites) {
    expect(site.length, plan.kind).toBe(plan.count);
    site.forEach((s, i) => {
      if (!plan.perch) { expect(clear(s.x, s.z)).toBe(true); expect(s.y).toBeCloseTo(groundHeight(s.x, s.z), 5); }
      for (const o of site.slice(i + 1)) expect(Math.hypot(s.x - o.x, s.z - o.z)).toBeGreaterThan(.45);
    });
  }
});

test("somebody walking up puts the whole flock in the air, and it comes down where nobody stands", () => {
  const f = new Flock(pigeons, false), [first] = f.birds;
  run(f, 3);
  expect(f.birds.every((b) => b.mode === "down")).toBe(true);
  const walker = [{ x: first.x, z: first.z, reach: 2.6 }];
  run(f, 3, walker);
  expect(f.why).toBe("frightened");
  expect(f.birds.every((b) => b.mode === "up")).toBe(true);
  expect(f.bursts).toBeGreaterThan(0);
  let nearest = 99;
  run(f, 60, walker, false, () => { for (const b of f.birds) if (b.mode === "down") nearest = Math.min(nearest, Math.hypot(b.x - walker[0].x, b.z - walker[0].z)); });
  expect(nearest).toBeGreaterThan(2);
  expect(f.site).not.toBe(0);
});

test("a passer-by moves only the birds at their feet", () => {
  const f = new Flock(pigeons, false);
  run(f, 2);
  const b = f.birds[4];
  run(f, .5, [{ x: b.x, z: b.z, reach: .7 }]);
  expect(f.mood).toBe("down");
  expect(f.birds.filter((o) => o.mode === "up").length).toBeLessThan(6);
});

for (const plan of [pigeons, gulls, starlings]) test(`in the air ${plan.kind}s keep together, apart from each other, off the ground and clear of the tree`, () => {
  for (const seed of [7, 1, 2, 3, 4, 5]) {
    const f = new Flock({ ...plan, soar: [1e9, 1e9], rest: [0, 0] }, false, seed), n = f.birds.length;
    run(f, 12);
    let widest = 0, frames = 0, tight = 0, lowest = 99, slowest = 99, fastest = 0, tree = 99;
    run(f, 40, NOBODY, false, () => {
      frames++;
      const cx = f.birds.reduce((s, b) => s + b.x, 0) / n, cz = f.birds.reduce((s, b) => s + b.z, 0) / n;
      f.birds.forEach((b, i) => {
        const speed = Math.hypot(b.vx, b.vy, b.vz);
        widest = Math.max(widest, Math.hypot(b.x - cx, b.z - cz)); lowest = Math.min(lowest, b.y);
        slowest = Math.min(slowest, speed); fastest = Math.max(fastest, speed);
        if (b.y < 14) tree = Math.min(tree, Math.hypot(b.x - FESTIVE_TREE.x, b.z - FESTIVE_TREE.z));
        for (let j = i + 1; j < n; j++) { const o = f.birds[j]; if ((b.x - o.x) ** 2 + (b.y - o.y) ** 2 + (b.z - o.z) ** 2 < .09) tight++; }
      });
    });
    expect(widest, `seed ${seed}`).toBeLessThan(plan.kind === "gull" ? 26 : 16);
    expect(lowest, `seed ${seed}`).toBeGreaterThan(3);
    expect(fastest).toBeLessThan(plan.pace[1] + .1); expect(slowest).toBeGreaterThan(plan.pace[0] * .7);
    if (plan.kind === "pigeon") expect(tree).toBeGreaterThan(3);
    // Hardly ever closer than a wing's length: pairs of birds in one frame.
    expect(tight / frames, `seed ${seed}`).toBeLessThan(.2);
  }
});

test("they land softly: no jump, slow at the end, wings folded", () => {
  for (const plan of [pigeons, gulls]) {
    const f = new Flock({ ...plan, rest: [16, 16], soar: [8, 8] }, false), last = f.birds.map((b) => ({ x: b.x, y: b.y, z: b.z, mode: b.mode }));
    let landings = 0, jump = 0, touch = 0;
    run(f, 90, NOBODY, false, () => f.birds.forEach((b, i) => {
      const o = last[i], moved = Math.hypot(b.x - o.x, b.y - o.y, b.z - o.z);
      jump = Math.max(jump, moved);
      if (b.mode === "down" && o.mode === "landing") { landings++; touch = Math.max(touch, moved); }
      Object.assign(o, { x: b.x, y: b.y, z: b.z, mode: b.mode });
    }));
    // Full speed along the ground while it comes down at up to 4 m/s.
    expect(jump, plan.kind).toBeLessThan(Math.hypot(plan.pace[1], 4) / 30 + .01);
    expect(touch, plan.kind).toBeLessThan(.12);
    expect(landings, plan.kind).toBeGreaterThan(plan.count);
    run(f, 40, NOBODY, true);
    const settled = f.birds.filter((b) => b.mode === "down" && b.since > .6);
    expect(settled.every((b) => b.fold > .95 && b.legs > .9), plan.kind).toBe(true);
  }
});

test("after dark they rest: pigeons and gulls on their spots, starlings hidden in the reeds", () => {
  for (const plan of [pigeons, gulls, starlings]) {
    const f = new Flock(plan, false);
    run(f, 80, NOBODY, true);
    expect(f.birds.every((b) => b.mode === "down"), plan.kind).toBe(true);
    expect(f.birds.every((b) => b.hidden === plan.hides), plan.kind).toBe(true);
    run(f, 60, NOBODY, true);
    expect(f.mood).toBe("down");
  }
});

test("the bodies are small enough to draw by the dozen, and every corner knows where it folds", () => {
  for (const kind of ["pigeon", "gull", "starling"] as const) {
    const { geometry, triangles } = birdBody(kind);
    expect(triangles).toBeLessThan(260);
    for (const name of ["position", "normal", "folded", "part", "color"]) expect(Array.from(geometry.getAttribute(name).array).every(Number.isFinite), name).toBe(true);
    // Folded, no bird is wider than its body and a little.
    const f = geometry.getAttribute("folded"); let wide = 0;
    for (let i = 0; i < f.count; i++) wide = Math.max(wide, Math.abs(f.getX(i)));
    expect(wide).toBeLessThan(.09);
  }
});
