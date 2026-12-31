import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { BAYS, KERB_BAYS, ROADS } from "../components/world/car-route";
import { groundHeight, resolveCar, resolvePosition, SURFACE } from "../components/world/layout";
import { backStreetAt } from "../components/world/back-streets";
import { inParkingRow, LANE_CARS, LANE_ROWS, PARKED, PARKING_ROWS, STANDING_CARS, STREET_CARS } from "../components/world/street-parking";

test("every parked car stands inside its row, level with the road, and stops a body", () => {
  expect(PARKED.length).toBeGreaterThan(12);
  for (const car of PARKED) {
    const m = STREET_CARS[car.model], s = Math.sin(car.heading), c = Math.cos(car.heading);
    for (const along of [-1, 0, 1]) {
      const x = car.x + s * along * (m.length / 2 - .1), z = car.z + c * along * (m.length / 2 - .1);
      expect(inParkingRow(x, z), `${m.id} at ${car.x.toFixed(1)}, ${car.z.toFixed(1)}`).toBe(true);
      expect(groundHeight(x, z, 0)).toBeCloseTo(SURFACE.road, 3);
      const [rx, rz] = resolvePosition(x, z, .3, 0);
      expect(Math.hypot(rx - x, rz - z)).toBeGreaterThan(.2);
    }
  }
  for (let i = 1; i < PARKED.length; i++) expect(Math.hypot(PARKED[i].x - PARKED[i - 1].x, PARKED[i].z - PARKED[i - 1].z)).toBeGreaterThan(5.4);
});

test("the rows leave the lanes and the marked bays free", () => {
  for (const road of ROADS) for (let i = 0; i < road.n; i++) {
    const [x, z] = resolveCar(road.x[i], road.z[i], 1);
    if (PARKING_ROWS.some((r) => Math.hypot(r.x - road.x[i], r.z - road.z[i]) < 20)) expect(Math.hypot(x - road.x[i], z - road.z[i]), `${road.id} ${road.x[i].toFixed(1)}, ${road.z[i].toFixed(1)}`).toBeLessThan(.01);
  }
  // A car pulls in along the kerb: some metres before and behind each bay stay clear.
  const rows = KERB_BAYS.filter((b) => b.places);
  expect(rows).toHaveLength(PARKING_ROWS.length);
  for (const bay of BAYS) expect(inParkingRow(bay.x, bay.z, 4)).toBe(false);
});

test("each ordinary car has its three files", () => {
  for (const { id } of STREET_CARS) for (const level of ["near", "lod", "far"]) expect(existsSync(`public/models/vehicles/${id}-${level}-v1.glb`), `${id} ${level}`).toBe(true);
});

test("whoever drives an ordinary car keeps the head below its roof", () => {
  // driverGeometry in traffic.tsx: the head sits .72 m above the seat, and the hair ends .165 m above its middle.
  for (const { id, seat, roof } of STREET_CARS) expect(Math.min(seat[1] + .72, roof - .12) + .165, id).toBeLessThan(roof - .02);
});

test("the cars in the lanes stand on the asphalt, stop a body and leave room to walk past", () => {
  expect(LANE_CARS.length).toBeGreaterThan(14);
  expect(STANDING_CARS.slice(PARKED.length)).toEqual(LANE_CARS);
  for (const car of LANE_CARS) {
    const m = STREET_CARS[car.model], s = Math.sin(car.heading), c = Math.cos(car.heading), at = `${m.id} at ${car.x.toFixed(1)}, ${car.z.toFixed(1)}`;
    for (const along of [-1, 0, 1]) for (const across of [-1, 1]) {
      const l = along * m.length / 2, w = across * m.width / 2, x = car.x + s * l + c * w, z = car.z + c * l - s * w;
      expect(backStreetAt(x, z), at).toBe("lane"); expect(groundHeight(x, z, 0), at).toBeCloseTo(SURFACE.road, 3);
    }
    const [rx, rz] = resolvePosition(car.x + .1, car.z, .3, 0);
    expect(Math.hypot(rx - car.x - .1, rz - car.z), at).toBeGreaterThan(.2);
  }
  // The kerb is on the left of each row: to the right of the cars the lane is free from end to end.
  for (const r of LANE_ROWS) for (let t = -r.places * 3.2; t <= r.places * 3.2; t += .4) {
    const s = Math.sin(r.heading), c = Math.cos(r.heading), x = r.x + s * t - c * 1.75, z = r.z + c * t + s * 1.75, [rx, rz] = resolvePosition(x, z, .45, 0);
    expect(Math.hypot(rx - x, rz - z), `beside the row at ${r.x}, ${r.z}`).toBeLessThan(.001);
  }
});
