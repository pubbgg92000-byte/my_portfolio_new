/**
 * Rows of town houses on the lots beside the ring road: brick, brownstone and limestone, four to a lot, with steps up to the door, iron
 * railings, fire escapes and a shop here and there. Only numbers: layout.ts takes the lots and the colliders from here, city-forms.ts
 * the parts, env-buildings.tsx the walls, and city.tsx the pavement and what stands on it.
 */
export type TerraceStyle = "brick" | "brownstone" | "limestone" | "shop";
export const STYLES: readonly TerraceStyle[] = ["brick", "brownstone", "limestone", "shop"];
export type TownHouse = {
  z: number; style: TerraceStyle; floors: number; tint: string; cornice: string; /** The door is in the first or the last of three bays, by z. */ door: -1 | 1;
  escape: boolean; /** Number of the style plus a fraction from which the shader draws everything else. */ seed: number;
};
export type Terrace = { side: 1 | -1; x: number; z: number; houses: TownHouse[] };

/** Width of a house, height of the raised ground floor, of a storey, and of the wall above the last one (m). */
export const HOUSE = { width: 6.5, base: .95, storey: 3.3, top: .75, perLot: 4 } as const;
/** |x| of the fronts, how deep the houses are, the outer edge of the ring road's pavement, and the height of the paving between. */
export const FRONT = 141.5, DEEP = 17, WALK_FROM = 131.7, WALK_TOP = .2;
/** How far the steps and the railings of the front yards reach out. */
export const YARD = 1.75;
const LOTS: readonly [side: 1 | -1, z: number][] = [[-1, -78], [-1, -52], [-1, 52], [-1, 78], [-1, 104], [1, 52], [1, 78], [1, 104]];
export const terraceLot = (x: number, z: number) => Math.abs(x) === 150 && LOTS.some(([side, at]) => side === Math.sign(x) && at === z);

const TINT: Record<TerraceStyle, readonly string[]> = {
  brick: ["#84503f", "#744338", "#906250", "#674339"], brownstone: ["#66503f", "#75604d", "#584638"], limestone: ["#c6b99f", "#cdc3ae", "#b5a88f"], shop: ["#7b4838", "#6e5143", "#946c57"],
};
const CORNICE = ["#3f5f50", "#4a3428", "#2f3437", "#c9bda4", "#5a3b30"];

/** `lots`: the side and the middle of every row of four houses. */
export function buildRows(lots: readonly (readonly [side: 1 | -1, z: number])[], seed: number): Terrace[] {
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647, of = <T,>(list: readonly T[]) => list[Math.floor(next() * list.length)];
  let last: TownHouse | null = null;
  return lots.map(([side, z]) => ({
    side, x: side * FRONT, z,
    houses: Array.from({ length: HOUSE.perLot }, (_, i) => {
      const k = next();
      let style: TerraceStyle = i === 1 && next() < .8 ? "shop" : k < .46 ? "brick" : k < .76 ? "brownstone" : "limestone";
      if (last && style === last.style && style !== "brick") style = "brick";
      let tint = of(TINT[style]);
      if (last?.tint === tint) tint = TINT[style][(TINT[style].indexOf(tint) + 1) % TINT[style].length];
      const floors = next() < .55 ? 4 : next() < .5 ? 5 : 3, part = .02 + next() * .96;
      return (last = { z: z + (i - (HOUSE.perLot - 1) / 2) * HOUSE.width, style, floors, tint, cornice: of(CORNICE), door: part < .5 ? -1 : 1, escape: (style === "brick" || style === "shop") && next() < .55, seed: STYLES.indexOf(style) + part });
    }),
  }));
}
export const TERRACES: readonly Terrace[] = buildRows(LOTS, 4177);
export const houseHeight = (h: TownHouse) => WALK_TOP + HOUSE.base + h.floors * HOUSE.storey + HOUSE.top;
/** z of the middle of the front door. */
export const doorAt = (h: TownHouse) => h.z + h.door * HOUSE.width / 3;

export type Rect = { x: number; z: number; w: number; d: number };
/** The front yard of every house that has one, with its steps and railings: nobody walks there. */
export const yardsOf = (rows: readonly Terrace[]): Rect[] => rows.flatMap((t) => t.houses.filter((h) => h.style !== "shop").map((h) => ({ x: t.side * (FRONT - YARD / 2), z: h.z, w: YARD, d: HOUSE.width })));
export const YARDS: readonly Rect[] = yardsOf(TERRACES);
/** The pavement in front of each lot. */
export const WALKS: readonly Rect[] = TERRACES.map((t) => ({ x: t.side * (WALK_FROM + FRONT) / 2, z: t.z, w: FRONT - WALK_FROM, d: HOUSE.width * HOUSE.perLot }));
export const onTerraceWalk = (x: number, z: number) => Math.abs(x) > WALK_FROM && Math.abs(x) < FRONT && WALKS.some((w) => Math.sign(w.x) === Math.sign(x) && Math.abs(z - w.z) <= w.d / 2);

/** What stands on that pavement. `pit` is a street tree in a bed with a low iron fence. */
export type Piece = { kind: "pit" | "bin" | "post box" | "hydrant" | "bench" | "tub" | "board" | "skip" | "news" | "phone" | "crates" | "cart" | "hoop"; x: number; z: number; /** Facing the houses (1) or the road. */ side: 1 | -1; /** The way it faces along x, instead of `side`. */ front?: 1 | -1; /** It faces along z instead of x. */ turn?: true; /** Height of the ground there, when it is not that pavement. */ y?: number };
export const PIECE_SIZE: Record<Piece["kind"], [w: number, d: number]> = { pit: [1.7, 2], skip: [1.25, 2.1], news: [.5, 1.6], phone: [.9, .9], crates: [.8, 1.3], cart: [1.15, 2.2], hoop: [.3, .3], bin: [.56, .56], "post box": [.56, .62], hydrant: [.34, .34], bench: [.62, 1.9], tub: [.6, .6], board: [.6, .66] };
/** Width and depth of a piece as it stands. */
export const pieceSize = (p: Piece): [number, number] => { const [w, d] = PIECE_SIZE[p.kind]; return p.turn ? [d, w] : [w, d]; };
export const PIECES: readonly Piece[] = TERRACES.flatMap(({ side, z, houses }, i) => {
  const at = (kind: Piece["kind"], out: number, along: number): Piece => ({ kind, x: side * out, z: z + along, side });
  const list = [at("pit", 134.6, -8.2), at("pit", 134.6, 7.4), at("bin", 134, -4.6 + (i % 3)), at(i % 2 ? "bench" : "post box", 134.2, 2.4), at("hydrant", 133.7, 11.4)];
  for (const h of houses) if (h.style === "shop") list.push(at("board", 138.9, h.z - z - 1.9), ...[-1, 1].map((k) => at("tub", 141.05, h.z - z + k * 2.85)));
  return list;
});
