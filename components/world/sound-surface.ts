// What a foot lands on, from where it lands. Plain TypeScript: no audio here, so it can be tested without a browser.
import { onCoastRoad } from "./coast-road";
import { onRoad } from "./people-crowd";
import { AVENUE, BEACH_RADIUS, groundHeight, insideHall, ISLAND_RADIUS, MAKER_STREET, PAVEMENT_HEIGHT, PIER, PLAZA, PLINTH, RING, ringDistance } from "./layout";
import { HILLS, TRAIL_WIDTH, trailAt } from "./hills";
import { roomAt } from "./mansion-derive";
import { THEMES } from "./mansion-rooms";

export type Surface = "marble" | "stone" | "carpet" | "wood" | "concrete" | "asphalt" | "grass" | "sand" | "gravel";

/**
 * The floor of a mansion room. Marble and stone rooms ring; a theatre or a room with a rug on boards is carpeted; the rest
 * (parquet) is wood.
 */
function roomFloor(x: number, y: number, z: number): Surface {
  const room = roomAt(x, z, y);
  if (!room) return "marble";
  const theme = THEMES[room.theme];
  if (theme.floor === "marble") return "marble";
  if (theme.floor === "carpet" || (theme.floor === "wood" && theme.rug)) return "carpet";
  return "wood";
}

/** The ground under (x, z); `y` is the height of the feet, which tells the floors of the mansion apart. */
export function surfaceAt(x: number, y: number, z: number): Surface {
  if (insideHall(x, z, y)) return roomFloor(x, y, z);
  if (Math.abs(x - PIER.x) < PIER.width / 2 && z > PIER.from - 2) return "wood";
  if (Math.hypot(x, z) > ISLAND_RADIUS + 6 && Math.hypot(x, z) <= BEACH_RADIUS + 14) return "sand";
  // Hills: the trail is gravel, the rest grass.
  if (x > HILLS.minX && x < HILLS.maxX && z > HILLS.minZ && z < HILLS.maxZ) return trailAt(x, z).d < TRAIL_WIDTH + .3 ? "gravel" : "grass";
  // The mansion's plinth and terrace, and the plaza in front: stone.
  if (x > PLINTH.minX && x < PLINTH.maxX && z > PLINTH.minZ && z < PLINTH.maxZ + 6) return "stone";
  if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.radius) return "stone";
  if (onRoad(x, z)) return "asphalt";
  // Maker Street and its café square are cobbled; the avenue's and the ring road's pavements are concrete.
  if (Math.abs(z - MAKER_STREET.z) < MAKER_STREET.halfWidth + 1.5 && x > MAKER_STREET.from - 2 && x < MAKER_STREET.to) return "stone";
  if (Math.hypot(x - MAKER_STREET.square.x, z - MAKER_STREET.square.z) < MAKER_STREET.square.radius) return "stone";
  if (onCoastRoad(x, z)) return "concrete";
  if (z >= AVENUE.from && z <= AVENUE.to && Math.abs(x) < AVENUE.width / 2 + 6) return "concrete";
  if (Math.abs(ringDistance(x, z)) < RING.roadWidth / 2 + 2.7 && groundHeight(x, z, 0) >= PAVEMENT_HEIGHT - .01) return "concrete";
  return "grass";
}

/** How each surface sounds: a burst of noise through a filter, plus a low knock. See sound-synth.ts. */
export type Recipe = {
  filter: BiquadFilterType; freq: number; q: number;
  /** Seconds the noise takes to die away. */ decay: number;
  gain: number;
  /** A low thud under the noise (Hz, 0 for none) and how strong it is. */ knock: number; knockGain: number;
  /** Gravel crunches: several short grains instead of one burst. */ grains: number;
};
export const RECIPES: Record<Surface, Recipe> = {
  marble: { filter: "bandpass", freq: 2400, q: 1.2, decay: .07, gain: 1, knock: 160, knockGain: .35, grains: 1 },
  stone: { filter: "bandpass", freq: 1500, q: 1, decay: .09, gain: .9, knock: 110, knockGain: .4, grains: 1 },
  carpet: { filter: "lowpass", freq: 420, q: .5, decay: .09, gain: .55, knock: 90, knockGain: .3, grains: 1 },
  wood: { filter: "bandpass", freq: 700, q: 1.4, decay: .11, gain: .9, knock: 140, knockGain: .6, grains: 1 },
  concrete: { filter: "bandpass", freq: 1900, q: .9, decay: .06, gain: .85, knock: 100, knockGain: .3, grains: 1 },
  asphalt: { filter: "bandpass", freq: 1100, q: .8, decay: .07, gain: .8, knock: 95, knockGain: .35, grains: 1 },
  grass: { filter: "bandpass", freq: 3200, q: .6, decay: .13, gain: .45, knock: 70, knockGain: .15, grains: 1 },
  sand: { filter: "bandpass", freq: 2600, q: .5, decay: .18, gain: .5, knock: 0, knockGain: 0, grains: 1 },
  gravel: { filter: "highpass", freq: 1800, q: .7, decay: .05, gain: .8, knock: 80, knockGain: .15, grains: 4 },
};
