import { expect, test } from "@playwright/test";
import { doorPath, outsideCar } from "../components/world/beauty-car-clearance";
import { ALL_SPECS, boardingPoints } from "../components/world/garage";
import { MOVE } from "../components/world/people-player";
import { PARKED } from "../components/world/traffic-drive-physics";

test("walkers stop outside each car at the bumpers, doors and corners after parking", () => {
  const r = MOVE.outdoor.radius;
  for (const spec of ALL_SPECS) for (const heading of [PARKED.heading, .73, -1.47]) {
    const car = { ...spec, ...PARKED, heading, y: .1 };
    const c = Math.cos(heading), s = Math.sin(heading);
    for (let angle = 0; angle < 6.28; angle += .1) {
      const start: [number, number] = [car.x + Math.cos(angle)*.88, car.z + Math.sin(angle)*.88];
      const [x,z] = outsideCar(start, r, .1, car);
      const side = Math.abs((x-car.x)*c - (z-car.z)*s) - spec.width/2;
      const end = Math.abs((x-car.x)*s + (z-car.z)*c) - spec.length/2;
      expect(Math.max(side,end)).toBeCloseTo(r, 6);
    }
  }
});

test("boarding from either bumper or the far door goes around the body", () => {
  for (const spec of ALL_SPECS) {
    const pathEnd = boardingPoints(spec).outside;
    const x = spec.width/2 + .32, z = spec.length/2 + .32;
    for (const from of [[0,z],[0,-z],[x,0],[x,-1],[-x,.5]] as [number, number][]) {
      const path = doorPath(spec, from, pathEnd);
      let min = Infinity;
      for (let i=0; i<=200; i++) {
        const p = path.at(i/200);
        min = Math.min(min, Math.max(Math.abs(p.x)-spec.width/2, Math.abs(p.z)-spec.length/2));
      }
      expect(min).toBeGreaterThan(.29);
      expect(path.at(1).x).toBeCloseTo(pathEnd.x);
      expect(path.at(1).z).toBeCloseTo(pathEnd.z);
    }
  }
});
