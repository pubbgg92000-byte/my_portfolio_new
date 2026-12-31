/**
 * Cars that stand along the kerb day and night, in rows of parking places cut into the pavement (env-roads.tsx draws them). They are
 * drawn with the traffic (traffic.tsx), in its batches, so they cost triangles but no draw call. Only numbers here: layout.ts takes
 * the colliders from this file, and car-route.ts the bays.
 */
export type ParkingRow = { x: number; z: number; /** The way the cars point; traffic keeps left, so the kerb is on their left. */ heading: number; places: number; width: number };
/** Length of one place (m), and what a row has over at both ends together. */
export const PLACE = 6.15, ROW_ENDS = .8;
export const PARKING_ROWS: readonly ParkingRow[] = [
  { x: 6, z: 146, heading: 0, places: 5, width: 2.1 }, { x: 6, z: 210, heading: 0, places: 3, width: 2.1 }, { x: -6, z: 143, heading: Math.PI, places: 5, width: 2.1 },
  { x: 130.3, z: -18, heading: 0, places: 5, width: 2.7 }, { x: 130.3, z: 48, heading: 0, places: 5, width: 2.7 },
];
export const rowLength = (row: ParkingRow) => row.places * PLACE + ROW_ENDS;

/** The ordinary cars (scripts/blender/cars/street.py), and two made from downloaded models (downloads.py): the hill wagon and the compact SUV. */
export const STREET_CARS = [
  { id: "estate", length: 4.85, width: 1.8, wheelbase: 2.8, wheelRadius: 0.335, seat: [-0.38, 0.5, 0.05], roof: 1.47, wheel: [0.9, 0.45] },
  { id: "off-roader", length: 4.77, width: 1.88, wheelbase: 2.78, wheelRadius: 0.385, seat: [-0.38, 0.68, 0.04], roof: 1.8, wheel: [1.08, 0.44] },
  { id: "pick-up", length: 5.4, width: 1.9, wheelbase: 3.34, wheelRadius: 0.39, seat: [-0.38, 0.68, 0.19], roof: 1.8, wheel: [1.06, 0.6] },
  { id: "people-carrier", length: 4.9, width: 1.88, wheelbase: 2.95, wheelRadius: 0.34, seat: [-0.38, 0.6, 0.27], roof: 1.74, wheel: [0.98, 0.72] },
  { id: "town-saloon", length: 5, width: 1.84, wheelbase: 2.92, wheelRadius: 0.33, seat: [-0.38, 0.46, -0.33], roof: 1.42, wheel: [0.88, 0.08] },
  { id: "hill-wagon", length: 4.17, width: 1.84, wheelbase: 2.54, wheelRadius: 0.362, seat: [-0.38, 0.78, 0.06], roof: 1.7, wheel: [1.12, 0.48] },
  { id: "compact-suv", length: 4.38, width: 1.86, wheelbase: 2.65, wheelRadius: 0.333, seat: [-0.38, 0.5, -0.04], roof: 1.44, wheel: [0.93, 0.38] },
] as const;
/** Colours of cars people keep for years: mostly dark, mostly grey. */
export const STREET_PAINTS = ["#1b1e23", "#4b525a", "#9aa0a6", "#dfe1e2", "#1f4a80", "#8a1f2b", "#22553f", "#f0ede4", "#b0762f"];

export type StreetCar = { x: number; z: number; heading: number; /** Which of STREET_CARS. */ model: number; paint: string };
/** Who stands where: a place is left free now and then, nobody parks exactly in the middle or quite straight. */
function park(rows: readonly ParkingRow[], seed: number): StreetCar[] {
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cars: StreetCar[] = [];
  let last = -1;
  for (const row of rows) for (let i = 0; i < row.places; i++) {
    const free = next() < .16, along = (i - (row.places - 1) / 2) * PLACE + (next() - .5) * .3, aside = (next() - .5) * .12 - (row.width - 2.1) * .25, turn = (next() - .5) * .03;
    let model = Math.floor(next() * STREET_CARS.length);
    if (model === last) model = (model + 1) % STREET_CARS.length;
    const paint = STREET_PAINTS[Math.floor(next() * STREET_PAINTS.length)];
    if (free) continue;
    last = model;
    const s = Math.sin(row.heading), c = Math.cos(row.heading);
    cars.push({ x: row.x + s * along + c * aside, z: row.z + c * along - s * aside, heading: row.heading + turn, model, paint });
  }
  return cars;
}
export const PARKED: readonly StreetCar[] = park(PARKING_ROWS, 29);

/** Rows in the lanes of more-blocks.ts, on the asphalt along one side. No traffic comes here, so they are no bays, and nothing is cut into a pavement. */
const EAST = Math.PI / 2;
export const LANE_ROWS: readonly ParkingRow[] = [
  { x: 26.35, z: 137.5, heading: 0, places: 3 }, { x: 106.9, z: 163, heading: 0, places: 2 }, // past the end of the town houses, and at the far end
  { x: 41, z: 152.7, heading: EAST, places: 2 }, { x: 93, z: 152.7, heading: EAST, places: 2 }, // behind the town houses
  { x: 40, z: 175.3, heading: -EAST, places: 3 }, { x: 67, z: 175.3, heading: -EAST, places: 2 }, { x: 94, z: 175.3, heading: -EAST, places: 2 }, // behind the shops
  { x: 145, z: 118.15, heading: EAST, places: 2 }, { x: -145, z: 118.15, heading: EAST, places: 2 }, { x: 177, z: -90.15, heading: -EAST, places: 2 },
].map((r) => ({ ...r, width: 2.1 }));
export const LANE_CARS: readonly StreetCar[] = park(LANE_ROWS, 51);
/** Everybody who never leaves the kerb. The cars in the lanes come last. */
export const STANDING_CARS: readonly StreetCar[] = [...PARKED, ...LANE_CARS];
/** Whether a point is in one of the rows, or within `reach` metres of one. */
export const inParkingRow = (x: number, z: number, reach = 0) => PARKING_ROWS.some((r) => Math.abs(x - r.x) < r.width / 2 + reach && Math.abs(z - r.z) < rowLength(r) / 2 + reach);
