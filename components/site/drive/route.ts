/** The road, as numbers only. Metres: z runs forward, x and `d` to the left. No Three.js here, so it can be tested alone. */
export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const smooth = (a: number, b: number, value: number) => { const t = clamp((value - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const BRIDGE_END = 236, CITY_END = 1010, ROAD_END = 1500;
export const HALF_ROAD = 7, PAVEMENT = 5, LAMP_GAP = 28, LANE = 3.3;

/** Sideways position of the centre line. Straight on the bridge, gentle bends in town, straight again into the light. */
export const centre = (z: number) => smooth(245, 360, z) * (1 - smooth(950, 1090, z)) * 26 * Math.sin((z - 250) / 92);
/** Direction of the road, in radians from straight ahead. */
export const heading = (z: number) => Math.atan((centre(z + .5) - centre(z - .5)));
export const onRoad = (z: number, d: number): [x: number, z: number] => {
  const turn = heading(z);
  return [centre(z) + d * Math.cos(turn), z - d * Math.sin(turn)];
};

export type StopKind = "start" | "skills" | "board" | "light";
/** `side` is the side of the road the hoarding stands on: 1 left, -1 right. */
export type Stop = { kind: StopKind; z: number; side: 1 | -1; slug?: string };
export const STOPS: readonly Stop[] = [
  { kind: "start", z: 34, side: 1 },
  { kind: "skills", z: 246, side: -1 },
  { kind: "board", z: 352, side: -1, slug: "meals-sdk-monorepo" },
  { kind: "board", z: 442, side: 1, slug: "apex-admin-panels" },
  { kind: "board", z: 532, side: -1, slug: "apex-design-system" },
  { kind: "board", z: 622, side: 1, slug: "mivi-official-website" },
  { kind: "board", z: 740, side: -1, slug: "staffly" },
  { kind: "board", z: 830, side: 1, slug: "studioflow" },
  { kind: "board", z: 920, side: -1, slug: "interview-coach" },
  { kind: "light", z: 1120, side: 1 },
];
/** Hoardings stand a little past the place where the car slows down. */
export const boardAt = ({ z, side }: Stop) => ({ z: z + 15, d: side * 18 });
/** The overhead signs: row in the picture, and where. */
export const GANTRIES = [{ row: 0, z: 284 }, { row: 1, z: 322 }, { row: 2, z: 690 }] as const;

/**
 * Where the car is for a journey value: whole numbers are stops, the parts between are road.
 * `hold` is 1 while the visitor is at a stop and 0 on the road between two.
 */
export function journey(at: number) {
  const last = STOPS.length - 1, value = clamp(at, 0, last), from = Math.min(Math.floor(value), last - 1), part = value - from;
  // The car never quite stands still: it creeps through a stop and covers most of the way in between.
  const eased = part * .12 + smooth(.12, .88, part) * .88;
  const hold = 1 - smooth(.23, .44, part) * (1 - smooth(.56, .77, part));
  return { z: mix(STOPS[from].z, STOPS[from + 1].z, eased), hold, stop: part < .5 ? from : from + 1, from, part };
}

export type Sky = { top: number[]; mid: number[]; low: number[]; glow: number[]; night: number };
const hex = (value: number) => [16, 8, 0].map((shift) => { const c = ((value >> shift) & 255) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const DAY: [z: number, sky: Sky][] = [
  [30, { top: hex(0x0d2440), mid: hex(0x3f6486), low: hex(0xe79a63), glow: hex(0xff9a55), night: .72 }],
  [220, { top: hex(0x0a1a30), mid: hex(0x27435f), low: hex(0xa9705a), glow: hex(0xd9713f), night: .9 }],
  [380, { top: hex(0x060d18), mid: hex(0x12263a), low: hex(0x3d4658), glow: hex(0x6a4a3a), night: 1 }],
  [880, { top: hex(0x070f1c), mid: hex(0x172c42), low: hex(0x4d5467), glow: hex(0x7a5648), night: 1 }],
  [1010, { top: hex(0x2f5273), mid: hex(0x90a3ad), low: hex(0xf3b584), glow: hex(0xffb070), night: .38 }],
  [1120, { top: hex(0x6f9cbd), mid: hex(0xcfcac0), low: hex(0xf3bd88), glow: hex(0xe8955a), night: 0 }],
];
/** Light over the route: blue hour, night, sunrise. */
export function skyAt(z: number): Sky {
  const next = DAY.findIndex(([at]) => at > z);
  if (next === 0) return DAY[0][1];
  if (next < 0) return DAY.at(-1)![1];
  const [a, one] = DAY[next - 1], [b, two] = DAY[next], t = smooth(a, b, z), blend = (x: number[], y: number[]) => x.map((v, i) => mix(v, y[i], t));
  return { top: blend(one.top, two.top), mid: blend(one.mid, two.mid), low: blend(one.low, two.low), glow: blend(one.glow, two.glow), night: mix(one.night, two.night, t) };
}
