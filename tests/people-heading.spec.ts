import { expect, test } from "@playwright/test";
import { corridorsFor, createCrowd, stepCrowd, MAKER_SITE, type Crowd } from "../components/world/people-crowd";
import { INDOOR_SITES } from "../components/world/people-indoor";
import { tourViews } from "../components/world/tour";
test("people face the way they walk and never glide sideways", () => {
  const run = (name: string, c: Crowd, p: (t: number) => { x: number; z: number } | null) => {
    let side = 0, back = 0, n = 0;
    for (let t = 0; t < 300; t += 1 / 30) {
      const was = c.agents.map((a) => [a.x, a.z, a.heading]);
      stepCrowd(c, 1 / 30, p(t));
      c.agents.forEach((a, i) => { const dx = a.x - was[i][0], dz = a.z - was[i][1], v = Math.hypot(dx, dz) * 30; n++;
        if (v < .15) return; const off = Math.abs(((Math.atan2(dx, dz) - a.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        if (off > .6) { side++; } if (off > 2) back++; });
    }
    expect(side / n, `${name} sideways`).toBeLessThan(.003);
    expect(back / n, `${name} backwards`).toBeLessThan(.0005);
  };
  run("plaza", createCrowd(12, 2026, corridorsFor(tourViews())), (t) => ({ x: Math.sin(t / 9) * 12, z: 40 + Math.sin(t / 15) * 20 }));
  run("maker", createCrowd(7, 41, [], MAKER_SITE), (t) => ({ x: 50 + Math.sin(t / 12) * 25, z: 192 }));
  for (const s of INDOOR_SITES) run(s.id, createCrowd(s.people, s.seed, corridorsFor(tourViews(), s.indoor.floor), s), (t) => ({ x: (s.bounds[0] + s.bounds[2]) / 2 + Math.sin(t / 17) * 3, z: (s.bounds[1] + s.bounds[3]) / 2 + Math.sin(t / 11) * 5 }));
});
