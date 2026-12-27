/** The bodies of the birds in flock.ts, at their real size: a body of rings, two wings that beat in two parts and fold, a tail and legs. */
import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import type { Kind } from "./flock";

type Ring = [z: number, y: number, w: number, h: number, back: string, belly: string];
type Shape = {
  /** Height of the middle of the body when it stands: legs and half the body. */ hip: number;
  /** Half width and half height of the body. */ w: number; h: number;
  /** Tail to beak along z, relative to the hips; the last ring is the tip of the beak. */ rings: Ring[]; sides: number;
  /** The first ring of the head, which moves on its own when it pecks. */ neck: number;
  /** One wing: span from the shoulder, where the wrist is, width, how far the tip lies back, how long it is folded. */
  wing: { span: number; wrist: number; chord: number; sweep: number; at: number; folded: number };
  tail: { from: number; to: number; w: number; colour: string; tip: string };
  /** Colours along the wing from the shoulder to the tip, front edge and back edge. */ front: string[]; rear: string[];
  leg: string; /** How far the body leans back when it stands. */ lean: number;
};

const SHAPES: Record<Kind, Shape> = {
  pigeon: {
    hip: .105, w: .056, h: .054, sides: 7, neck: 5, lean: .38,
    rings: [
      [-.125, .012, .012, .008, "#7d8795", "#8d96a3"], [-.08, .006, .037, .03, "#8a95a4", "#97a1af"], [-.02, 0, .055, .052, "#8592a3", "#95a0ae"], [.045, .002, .052, .053, "#75838f", "#8a7d92"],
      [.085, .022, .036, .038, "#3f7a62", "#6b5a86"], [.105, .05, .025, .026, "#357560", "#4c6a78"], [.122, .076, .022, .022, "#55657a", "#5d6c80"], [.142, .08, .016, .016, "#55657a", "#5d6c80"], [.152, .075, .007, .006, "#d8d4cf", "#35343a"], [.172, .07, .001, .001, "#35343a", "#35343a"],
    ],
    wing: { span: .29, wrist: .4, chord: .125, sweep: .06, at: .05, folded: .19 }, tail: { from: -.1, to: -.205, w: .05, colour: "#808b9a", tip: "#2f353f" },
    front: ["#93a0b0", "#93a0b0", "#8b97a7", "#6b7583", "#4a515c"], rear: ["#38404b", "#39414c", "#5a6370", "#4c545f", "#3a4049"], leg: "#c2505a",
  },
  gull: {
    hip: .165, w: .078, h: .076, sides: 8, neck: 5, lean: .2,
    rings: [
      [-.2, .02, .015, .012, "#f4f4f1", "#f4f4f1"], [-.13, .008, .05, .042, "#c3c9cf", "#f6f6f3"], [-.03, 0, .077, .074, "#aab3bb", "#f8f8f5"], [.07, .004, .072, .072, "#b4bcc3", "#f8f8f5"],
      [.135, .03, .048, .05, "#f5f5f2", "#f8f8f5"], [.17, .062, .037, .038, "#f7f7f4", "#f8f8f5"], [.205, .088, .034, .034, "#f7f7f4", "#f8f8f5"], [.24, .088, .024, .024, "#f3f3ef", "#f5f5f2"], [.255, .082, .011, .012, "#e5b13a", "#dfa52e"], [.3, .073, .004, .006, "#dd8f2b", "#c9402c"],
    ],
    wing: { span: .62, wrist: .44, chord: .17, sweep: .13, at: .08, folded: .33 }, tail: { from: -.17, to: -.3, w: .07, colour: "#f4f4f1", tip: "#f7f7f4" },
    front: ["#b0b8bf", "#aeb7be", "#aab3bb", "#7a8188", "#17191c"], rear: ["#f3f4f3", "#eef0f0", "#dfe3e5", "#4a4f55", "#111315"], leg: "#d9a441",
  },
  starling: {
    hip: .066, w: .034, h: .034, sides: 5, neck: 3, lean: .45,
    rings: [
      [-.075, .006, .008, .006, "#22252b", "#1c1f25"], [-.03, .001, .03, .028, "#23272d", "#1f2329"], [.025, .002, .032, .032, "#1f2c30", "#241f31"], [.06, .02, .02, .021, "#1d3431", "#2a2238"], [.082, .034, .017, .017, "#1b2428", "#1f2329"], [.096, .032, .005, .005, "#3b3428", "#3b3428"], [.12, .028, .001, .001, "#b39a4e", "#8a763c"],
    ],
    wing: { span: .175, wrist: .38, chord: .075, sweep: .05, at: .035, folded: .115 }, tail: { from: -.06, to: -.115, w: .024, colour: "#20242a", tip: "#1a1d22" },
    front: ["#262b32", "#2b3038", "#2b3038", "#272b32", "#1e2126"], rear: ["#1f2329", "#2f2f30", "#33312e", "#292a2c", "#1b1e22"], leg: "#7d4a3a",
  },
};

export type BirdBody = { geometry: BufferGeometry; /** For the shader: height of the hips, lean, wrist and half width. */ joints: [number, number, number, number]; triangles: number };

/**
 * `part` tells the shader what a corner belongs to: x the distance along a wing (negative on the right), y how much it follows the
 * head, z 1 for the legs. `folded` is where a corner of a wing lies on a bird that stands.
 */
export function birdBody(kind: Kind): BirdBody {
  const s = SHAPES[kind], position: number[] = [], colour: number[] = [], part: number[] = [], folded: number[] = [], index: number[] = [], c = new Color();
  const corner = (x: number, y: number, z: number, hex: string, p: [number, number, number] = [0, 0, 0], f: [number, number, number] = [x, y, z]) => {
    position.push(x, y, z); c.set(hex).toArray(colour, colour.length); part.push(...p); folded.push(...f);
    return position.length / 3 - 1;
  };
  // Body, neck, head and beak: one skin of rings.
  const rows = s.rings.map(([z, y, w, h, back, belly], r) => Array.from({ length: s.sides }, (_, i) => {
    const a = i / s.sides * Math.PI * 2, up = Math.cos(a);
    return corner(Math.sin(a) * w, s.hip + y + up * h, z, up > .1 ? back : belly, [0, r >= s.neck ? 1 : r === s.neck - 1 ? .45 : 0, 0]);
  }));
  for (let r = 1; r < rows.length; r++) for (let i = 0; i < s.sides; i++) {
    const j = (i + 1) % s.sides, [a, b] = [rows[r - 1], rows[r]];
    index.push(a[i], b[i], b[j], a[i], b[j], a[j]);
  }
  // Tail: a fan that opens to the back.
  const t = s.tail, root = [-1, 1].map((x) => corner(x * t.w * .35, s.hip + .012, t.from, t.colour)), fan = [-1, 0, 1].map((x) => corner(x * t.w, s.hip + .012, t.to + Math.abs(x) * .012, t.tip));
  index.push(root[0], fan[1], fan[0], root[0], root[1], fan[1], root[1], fan[2], fan[1]);
  // Wings: five stations from the shoulder to the tip, a front edge, a raised middle and a back edge.
  const g = s.wing, chords = [.9, 1, .92, .68, .16];
  for (const side of [1, -1]) {
    const stations = chords.map((width, k) => {
      const f = k / 4, reach = g.span * f, back = g.sweep * Math.max(0, f - g.wrist) / (1 - g.wrist);
      return [0, .4, 1].map((e) => {
        const z = g.at + (k === 1 ? .012 : 0) - back - e * g.chord * width, y = s.hip + s.h * .55 + (e === .4 ? g.chord * .07 : 0);
        // Folded, the wing lies along the flank with the tips crossing over the tail.
        const fy = s.h * (.62 - e * .95 * (1 - f * .75)), taper = 1 - f * .72, fx = s.w * Math.sqrt(Math.max(.12, 1 - (fy / s.h) ** 2)) * taper + .005;
        return corner(side * s.w * .6, y, z, e === 1 ? s.rear[k] : s.front[k], [side * (reach + .0001), 0, 0], [side * fx, s.hip + fy + f * .012, g.at + .02 - f * g.folded - e * .012]);
      });
    });
    for (let k = 1; k < 5; k++) for (let e = 0; e < 2; e++) {
      const [a, b, d, h] = [stations[k - 1][e], stations[k][e], stations[k][e + 1], stations[k - 1][e + 1]];
      index.push(a, b, d, a, d, h);
    }
  }
  // Legs: thin blades with three toes in one flat triangle.
  const leg = s.hip - s.h * .8, thin = s.w * .09;
  for (const side of [1, -1]) {
    const x = side * s.w * .42, at = (dx: number, y: number, z: number) => corner(x + dx, y, z, s.leg, [0, 0, 1]);
    const a = at(-thin, leg, 0), b = at(thin, leg, 0), d = at(thin, .004, .004), e = at(-thin, .004, .004), f = at(0, leg, -thin), h = at(0, leg, thin), i = at(0, .004, .004 + thin * 2), j = at(0, .004, .004 - thin * 2);
    const u = at(0, .003, -s.w * .3), v = at(s.w * .3, .003, s.w * .5), q = at(-s.w * .3, .003, s.w * .5);
    index.push(a, b, d, a, d, e, f, h, i, f, i, j, u, q, v);
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3)); geometry.setAttribute("color", new Float32BufferAttribute(colour, 3));
  geometry.setAttribute("part", new Float32BufferAttribute(part, 3)); geometry.setAttribute("folded", new Float32BufferAttribute(folded, 3));
  geometry.computeVertexNormals();
  return { geometry, joints: [s.hip, s.lean, g.span * g.wrist, s.w], triangles: index.length / 3 };
}
