/**
 * What stands inside the contact booth, seen through its window: one mesh in one draw call, with the light of the lamp over the
 * counter baked into its corners. Metres, in the frame of the booth: x along the counter, z towards the visitor.
 */
import { BoxGeometry, type BufferGeometry, Color, CylinderGeometry, Euler, Matrix4, PlaneGeometry, Quaternion, SphereGeometry, Vector3 } from "three";
import { merge, painted } from "./env-geom";
import { mulberry32 } from "./people-crowd";

/** Behind the opening: 4.2 wide, from the counter at 1.18 to 2.54, back wall at -1.1. */
const ROOM = { x: 2.2, floor: .1, top: 2.53, back: -1.1, front: .78 };
const LAMP = new Vector3(-.35, 2.12, .05);

export function boothInterior(): BufferGeometry {
  const parts: BufferGeometry[] = [], rng = mulberry32(5);
  const add = (g: BufferGeometry, hex: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.deleteAttribute("uv");
    flat.applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(1, 1, 1)));
    parts.push(painted(flat, hex));
  };
  const box = (w: number, h: number, d: number, hex: string, x: number, y: number, z: number, ry = 0, rz = 0) => add(new BoxGeometry(w, h, d), hex, x, y, z, 0, ry, rz);
  // Boards on the back wall, cut into pieces so that the light falls off across them.
  for (let i = 0; i < 11; i++) add(new PlaneGeometry(.394, ROOM.top - ROOM.floor, 1, 8), i % 3 === 1 ? "#c79a6a" : i % 2 ? "#bf9060" : "#cfa474", -2 + i * .4, (ROOM.top + ROOM.floor) / 2, ROOM.back);
  box(4.4, ROOM.top, .02, "#5a3b22", 0, ROOM.top / 2, ROOM.back - .02);
  for (const side of [-1, 1]) add(new PlaneGeometry(ROOM.front - ROOM.back, ROOM.top - ROOM.floor, 5, 8), "#b98a5b", side * ROOM.x, (ROOM.top + ROOM.floor) / 2, (ROOM.front + ROOM.back) / 2, 0, -side * Math.PI / 2);
  add(new PlaneGeometry(ROOM.x * 2, ROOM.front - ROOM.back, 12, 5), "#d8b48a", 0, ROOM.top, (ROOM.front + ROOM.back) / 2, Math.PI / 2);
  add(new PlaneGeometry(ROOM.x * 2, ROOM.front - ROOM.back, 8, 3), "#6e4a2c", 0, ROOM.floor, (ROOM.front + ROOM.back) / 2, -Math.PI / 2);
  // Two shelves of books, boxes and a plant.
  const spines = ["#a83f2c", "#2f6d62", "#e3b45c", "#2f4a6e", "#efe3cb", "#7a4b6a", "#c4692f", "#4d6b45"];
  for (const [y, from, to] of [[1.42, .3, 2.05], [1.93, .3, 2.05], [1.93, -2.05, -.95]] as const) {
    box(to - from + .1, .04, .28, "#7b5231", (from + to) / 2, y, ROOM.back + .15);
    for (const x of [from + .12, to - .12]) box(.04, .14, .2, "#5d3c22", x, y - .09, ROOM.back + .11);
    let x = from + .06;
    while (x < to - .1) {
      const w = .03 + rng() * .035, h = .2 + rng() * .12;
      // A gap now and then, and a book that leans into it.
      if (rng() < .12) { x += .1 + rng() * .1; continue; }
      const lean = rng() < .1 ? .16 : 0;
      box(w, h, .17 + rng() * .04, spines[Math.floor(rng() * spines.length)], x + w / 2 + lean * .1, y + .02 + h / 2, ROOM.back + .14, 0, -lean);
      x += w + .004 + lean * .3;
    }
  }
  // Letters and photographs pinned to a cork board.
  box(1.0, .62, .03, "#7b5231", -.35, 1.72, ROOM.back + .02); box(.94, .56, .035, "#b67f4c", -.35, 1.72, ROOM.back + .023);
  for (let i = 0; i < 9; i++) {
    const tall = i % 4 === 1, x = -.7 + (i % 5) * .175 + rng() * .02, y = 1.6 + Math.floor(i / 5) * .25 + rng() * .03;
    box(tall ? .11 : .15, tall ? .15 : .1, .006, ["#fbf6ea", "#f0dcc0", "#dbe8ea", "#f7efe0"][i % 4], x, y, ROOM.back + .045, 0, (rng() - .5) * .22);
    box(.016, .016, .02, i % 2 ? "#c4392f" : "#2f6d8a", x, y + (tall ? .055 : .035), ROOM.back + .055);
  }
  // On the counter: a laptop, a tray of envelopes, a mug of pens, a bell and a small plant.
  const top = 1.18;
  box(4.3, .06, .5, "#8a5a35", 0, top - .03, .5);
  box(.36, .016, .25, "#c9ccd0", .55, top + .01, .5, .25); add(new BoxGeometry(.36, .24, .012), "#c9ccd0", .6, top + .13, .66, .28, .25);
  add(new BoxGeometry(.33, .2, .004), "#9fd6ea", .597, top + .132, .65, .28, .25);
  box(.34, .05, .26, "#6b4426", -1.15, top + .025, .52, -.1);
  for (let i = 0; i < 5; i++) box(.26, .012, .17, i % 2 ? "#f4ead6" : "#fbf7ee", -1.15 + rng() * .02, top + .06 + i * .013, .52, -.1 + (rng() - .5) * .2);
  add(new CylinderGeometry(.045, .04, .11, 12), "#c4492f", -.6, top + .055, .55);
  for (let i = 0; i < 4; i++) add(new CylinderGeometry(.005, .005, .17, 5), spines[i + 1], -.6 + (i - 1.5) * .014, top + .15, .55 + (i % 2) * .015, (i % 2 - .5) * .3, 0, (i - 1.5) * .14);
  add(new SphereGeometry(.05, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), "#e0b64f", 1.15, top + .012, .6); add(new CylinderGeometry(.058, .06, .014, 14), "#3a2a1c", 1.15, top + .007, .6);
  add(new CylinderGeometry(.075, .055, .12, 10), "#e9dfcc", 1.68, top + .06, .48);
  for (let i = 0; i < 16; i++) { const a = i * 2.4, r = .03 + (i % 4) * .02; add(new BoxGeometry(.012, .19, .035), i % 3 ? "#4f8a4a" : "#6da557", 1.68 + Math.sin(a) * r * 1.6, top + .2, .48 + Math.cos(a) * r * 1.6, Math.cos(a) * r * 8, a, -Math.sin(a) * r * 8); }
  // The lamp over the counter.
  add(new CylinderGeometry(.006, .006, .3, 5), "#2c2420", LAMP.x, LAMP.y + .3, LAMP.z);
  add(new CylinderGeometry(.05, .19, .16, 18, 1, true), "#23564b", LAMP.x, LAMP.y + .08, LAMP.z);
  const shell = merge(parts);
  // Light from the lamp: by distance and angle, with what faces away and the corners of the room left dimmer.
  const p = shell.attributes.position, n = shell.attributes.normal, c = shell.attributes.color, to = new Vector3(), at = new Vector3(), face = new Vector3(), warm = new Color("#ffd9a0");
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i); face.fromBufferAttribute(n, i);
    to.copy(LAMP).sub(at);
    const d = to.length(), facing = Math.max(0, to.normalize().dot(face));
    const edge = Math.min(1, .55 + Math.min(ROOM.x - Math.abs(at.x), at.z - ROOM.back + .12, .5) * 1.1);
    // The sky through the window lights what faces it.
    const light = (.26 + .1 * Math.max(0, face.z) + facing * 2.1 / (1 + d * d)) * edge;
    c.setXYZ(i, c.getX(i) * light * warm.r, c.getY(i) * light * warm.g, c.getZ(i) * light * warm.b);
  }
  // The bulb itself, brighter than anything it lights.
  const bulb = new SphereGeometry(.06, 12, 8).toNonIndexed().translate(LAMP.x, LAMP.y + .02, LAMP.z);
  bulb.deleteAttribute("uv");
  const bright = painted(bulb, "#fff0cf"), b = bright.attributes.color;
  for (let i = 0; i < b.count; i++) b.setXYZ(i, b.getX(i) * 1.8, b.getY(i) * 1.8, b.getZ(i) * 1.8);
  return merge([shell, bright]);
}
