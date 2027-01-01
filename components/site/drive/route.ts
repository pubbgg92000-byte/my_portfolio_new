/** The road, as numbers only. Metres: z runs forward, x and `d` to the left. No Three.js here, so it can be tested alone. */
export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const smooth = (a: number, b: number, value: number) => { const t = clamp((value - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const BRIDGE_END = 236, CITY_END = 1090, ROAD_END = 1580;
export const HALF_ROAD = 7, PAVEMENT = 5, LAMP_GAP = 28, LANE = 3.3;

/** Where the bends begin and end: also used by the shaders in light.ts. */
export const BENDS = [245, 360, 1010, 1170] as const;
/** Sideways position of the centre line. Straight on the bridge, gentle bends in town, straight again into the light. */
export const centre = (z: number) => smooth(BENDS[0], BENDS[1], z) * (1 - smooth(BENDS[2], BENDS[3], z)) * 26 * Math.sin((z - 250) / 92);
/** Direction of the road, in radians from straight ahead. */
export const heading = (z: number) => Math.atan((centre(z + .5) - centre(z - .5)));
export const onRoad = (z: number, d: number): [x: number, z: number] => {
  const turn = heading(z);
  return [centre(z) + d * Math.cos(turn), z - d * Math.sin(turn)];
};

export type StopKind = "start" | "pylon" | "shop" | "skills" | "board" | "light";
/** `side` is the side of the road the hoarding or shop stands on: 1 left, -1 right. The words take the other side. */
export type Stop = { kind: StopKind; z: number; side: 1 | -1; slug?: string };
export const STOPS: readonly Stop[] = [
  { kind: "start", z: 34, side: -1 },
  { kind: "pylon", z: 124, side: -1 },
  { kind: "shop", z: 268, side: 1 },
  { kind: "skills", z: 346, side: -1 },
  { kind: "board", z: 440, side: -1, slug: "meals-sdk-monorepo" },
  { kind: "board", z: 530, side: 1, slug: "apex-admin-panels" },
  { kind: "board", z: 620, side: -1, slug: "apex-design-system" },
  { kind: "board", z: 710, side: 1, slug: "mivi-official-website" },
  { kind: "board", z: 826, side: -1, slug: "staffly" },
  { kind: "board", z: 914, side: 1, slug: "studioflow" },
  { kind: "board", z: 1002, side: -1, slug: "interview-coach" },
  { kind: "light", z: 1210, side: -1 },
];
/** Index of the first hoarding; the others follow it without a gap. */
export const FIRST_BOARD = STOPS.findIndex(({ kind }) => kind === "board");
/** The grocery: its middle on the road, and its width. */
export const SHOP = { z: 285, width: 19 };
export type Shot = "chase" | "low" | "left" | "right" | "drone";
/** The camera between two stops: one shot per leg, so the same view does not come twice in a row. */
export const LEGS: readonly Shot[] = ["low", "left", "right", "low", "chase", "right", "low", "drone", "right", "low", "drone"];
/** Hoardings stand a little past the place where the car slows down. */
export const boardAt = ({ z, side }: Stop) => ({ z: z + 15, d: side * 18 });
/** The overhead signs: row in the picture, and where. */
export const GANTRIES = [{ row: 0, z: 384 }, { row: 1, z: 416 }, { row: 2, z: 776 }] as const;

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
  [30, { top: hex(0x1f4a78), mid: hex(0x6b93b2), low: hex(0xf6ad72), glow: hex(0xff9a55), night: .6 }],
  [230, { top: hex(0x1a3d68), mid: hex(0x4d7396), low: hex(0xe39a70), glow: hex(0xe8814c), night: .76 }],
  [380, { top: hex(0x122c50), mid: hex(0x305478), low: hex(0x8d7a88), glow: hex(0x8a5c48), night: .82 }],
  [715, { top: hex(0x14305a), mid: hex(0x3a5f86), low: hex(0x9c8792), glow: hex(0xa06a50), night: .78 }],
  [800, { top: hex(0x3f76a6), mid: hex(0xa3bccb), low: hex(0xf8bf90), glow: hex(0xffb070), night: .26 }],
  [880, { top: hex(0x5a9ccf), mid: hex(0xbcd3de), low: hex(0xfbdcb8), glow: hex(0xf0a868), night: .03 }],
  [1210, { top: hex(0x62a8dc), mid: hex(0xcbe0ea), low: hex(0xf6efdf), glow: hex(0xe8b078), night: 0 }],
];
/** Light over the route: dusk, evening, morning. */
export function skyAt(z: number): Sky {
  const next = DAY.findIndex(([at]) => at > z);
  if (next === 0) return DAY[0][1];
  if (next < 0) return DAY.at(-1)![1];
  const [a, one] = DAY[next - 1], [b, two] = DAY[next], t = smooth(a, b, z), blend = (x: number[], y: number[]) => x.map((v, i) => mix(v, y[i], t));
  return { top: blend(one.top, two.top), mid: blend(one.mid, two.mid), low: blend(one.low, two.low), glow: blend(one.glow, two.glow), night: mix(one.night, two.night, t) };
}
