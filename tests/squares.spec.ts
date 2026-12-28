import { expect, test } from "@playwright/test";
import { BoxGeometry, BufferGeometry, PlaneGeometry, Sphere, Vector3 } from "three";
import { draws, openDraws, PERSON, PHONE_CALLS, sharpFits, take } from "../components/world/draw-budget";
import { cutSquares, SMALL_REACH, withinReach } from "../components/world/squares";
import { terraceFurniture } from "../components/world/terrace-furniture";
import { lensFor } from "../components/world/view-cone";

/** Every triangle as text, whatever the order of the triangles or the corners' numbers. */
function triangles(g: BufferGeometry) {
  const { position, normal } = g.attributes, n = g.index?.count ?? position.count, v = new Vector3(), out: string[] = [];
  const corner = (i: number) => { const k = g.index ? g.index.getX(i) : i; return [v.fromBufferAttribute(position, k), v.clone().fromBufferAttribute(normal, k)].map((p) => p.toArray().map((x) => x.toFixed(4)).join()).join("/"); };
  for (let i = 0; i < n; i += 3) out.push([corner(i), corner(i + 1), corner(i + 2)].join(" "));
  return out.sort();
}

test("cutting a mesh into squares keeps every triangle once, with its corners in order", () => {
  const ground = new PlaneGeometry(200, 120, 25, 15).rotateX(-Math.PI / 2), box = new BoxGeometry(90, 4, 90, 6, 1, 6).toNonIndexed();
  for (const whole of [ground, box]) {
    const squares = cutSquares(whole, 40);
    expect(squares.length).toBeGreaterThan(4);
    expect(squares.flatMap(triangles).sort()).toEqual(triangles(whole));
  }
});

test("a square is no bigger than its side and the triangles that stick out of it", () => {
  for (const square of cutSquares(new PlaneGeometry(200, 200, 40, 40).rotateX(-Math.PI / 2), 40)) {
    square.computeBoundingBox();
    const size = square.boundingBox!.getSize(new Vector3());
    expect(Math.max(size.x, size.z)).toBeLessThanOrEqual(50);
  }
});

test("a sideways phone sees as wide as a desktop window, and every other screen keeps its lens", () => {
  const wide = (fov: number, aspect: number) => 2 * Math.atan(Math.tan(lensFor(fov, aspect) * Math.PI / 360) * aspect) * 180 / Math.PI;
  for (const aspect of [390 / 844, 1, 16 / 10, 16 / 9]) expect(lensFor(57, aspect)).toBe(57);
  for (const aspect of [667 / 375, 844 / 390, 932 / 430]) expect(wide(57, aspect)).toBeLessThan(89);
  expect(wide(62, 844 / 390), "running still widens the view").toBeGreaterThan(wide(57, 844 / 390) + 3);
});

test("a phone has a limit on draw calls too, and somebody close by costs one either way", () => {
  const open = (calls: number, frame: number) => { draws.place.calls = draws.place.triangles = draws.spent.calls = draws.spent.triangles = 0; openDraws({ calls, triangles: 90_000, frame }, 0, true); };
  open(PHONE_CALLS - 1, 9001);
  expect(take(1, PERSON.plain)).toBe(true);
  expect(take(1, PERSON.plain)).toBe(false);
  open(PHONE_CALLS + 3, 9002);
  expect(sharpFits(), "triangles are free, so in full").toBe(true);
});

test("a phone leaves out only low street furniture, and only where it is a few dots tall", () => {
  const all = terraceFurniture(true), tall = terraceFurniture(true, false, "tall"), low = terraceFurniture(true, false, "low");
  expect(tall.length).toBeGreaterThan(0); expect(tall.length + low.length).toBe(all.length);
  // A sideways phone: 412 dots for a view 47 degrees high.
  const dots = (metres: number) => metres / SMALL_REACH * 412 / (2 * Math.tan(47 * Math.PI / 360));
  for (const g of low) { g.computeBoundingBox(); expect(dots(g.boundingBox!.max.y - g.boundingBox!.min.y)).toBeLessThan(6.5); }
  const ball = new Sphere(new Vector3(200, 0, 0), 20);
  expect(withinReach(ball, SMALL_REACH, 69, 0, 0)).toBe(false); expect(withinReach(ball, SMALL_REACH, 71, 0, 0)).toBe(true);
  expect(withinReach(ball, Infinity, -900, 0, 0), "everything else stays at any distance").toBe(true);
});
