import { expect, test } from "@playwright/test";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { type BufferGeometry, Matrix4, Vector3 } from "three";
import { APRON, CABIN_FLOOR, CAR_SPECS, PORCH_CARS, whereabouts } from "../components/world/garage";
import { pavedHeight } from "../components/world/layout";
import { plainWheel, turnWheel } from "../components/world/traffic-vehicles";

// Pure logic: no browser, no WebGL.
test.skip(({ isMobile }) => !!isMobile, "logic only");

const dir = join(process.cwd(), "public/models/vehicles");

/** How far the metal of a wheel lies towards the outside of the car, by area: the rim and spokes against the middle of the tyre. */
async function rims(file: string) {
  await MeshoptDecoder.ready;
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder }).read(join(dir, file));
  return doc.getRoot().listNodes().filter((n) => /^wheel_[fr][lr]$/.test(n.getName())).map((node) => {
    const hub = node.getWorldTranslation(), at = new Matrix4(), p = new Vector3();
    let sum = 0, area = 0;
    // The turn the game gives the wheel, a little steered and rolled, about its hub.
    const turn = turnWheel(new Matrix4(), hub, .1, 1), home = new Matrix4().makeTranslation(-hub[0], -hub[1], -hub[2]);
    node.traverse((n) => n.getMesh()?.listPrimitives().filter((q) => q.getMaterial()?.getName() === "METAL").forEach((q) => {
      at.fromArray(n.getWorldMatrix()).premultiply(home).premultiply(turn);
      const position = q.getAttribute("POSITION")!, index = q.getIndices()!;
      const corner = (i: number) => p.fromArray(position.getElement(index.getScalar(i), [])).applyMatrix4(at).clone();
      for (let i = 0; i < index.getCount(); i += 3) {
        const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)], size = b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
        sum += size * ((a.x + b.x + c.x) / 3 - hub[0]) * Math.sign(hub[0]); area += size;
      }
    }));
    return { name: node.getName(), out: sum / area };
  });
}

test("the rims of every car face outwards on both sides, as the game turns its wheels", async () => {
  // The retro car's wheels are one material and the same on both faces; the `far` models have no rims of their own.
  const files = readdirSync(dir).filter((f) => f.endsWith(".glb") && !/retro|far/.test(f));
  expect(files.length).toBeGreaterThanOrEqual(14);
  for (const file of files) {
    const wheels = await rims(file);
    expect(wheels.length, file).toBe(4);
    for (const w of wheels) expect(w.out, `${file} ${w.name}`).toBeGreaterThan(.005);
  }
});

test("a wheel stands on the road while it steers and rolls, and rolls forwards", () => {
  for (const { wheelRadius: r } of CAR_SPECS) for (const side of [1, -1]) for (const round of [12, 18, 24]) {
    const g = plainWheel(r, side, round), hub = [side * .8, r, 1.4] as const, m = new Matrix4();
    for (const spin of [0, .4, 1, 2.7]) {
      const turned = g.clone().applyMatrix4(turnWheel(m, hub, .3, spin));
      turned.computeBoundingBox();
      // A flat side may lift it by the little that a corner stands out.
      expect(turned.boundingBox!.min.y).toBeGreaterThan(-1e-6);
      expect(turned.boundingBox!.min.y).toBeLessThan(r * (1 - Math.cos(Math.PI / round)) + 1e-6);
    }
    // The top of the wheel moves towards the nose (+z).
    expect(new Vector3(0, r, 0).applyMatrix4(turnWheel(m, hub, 0, .2)).z).toBeGreaterThan(hub[2]);
  }
});

test("the round wheel shows its rim outside, with light and dark parts, for four triangles a side", () => {
  const facing = (g: BufferGeometry, side: number) => {
    const n = g.attributes.normal, p = g.attributes.position; let most = -Infinity;
    for (let i = 0; i < p.count; i++) if (n.getX(i) * side > .9) most = Math.max(most, p.getX(i) * side);
    return most;
  };
  for (const side of [1, -1]) for (const round of [12, 18, 24]) {
    const g = plainWheel(.35, side, round);
    expect(g.attributes.position.count / 3).toBe(round * 4);
    expect(facing(g, side)).toBeGreaterThan(.115); expect(facing(g, -side)).toBe(-Infinity);
    const c = g.attributes.color, rim = Array.from({ length: round }, (_, i) => c.getX((round * 3 + i) * 3) > .2);
    expect(rim.filter(Boolean).length).toBeGreaterThanOrEqual(round / 2);
    expect(rim.filter((x) => !x).length).toBeGreaterThanOrEqual(round / 3);
  }
});

test("the cars of the row stand on the paving, not in it", () => {
  for (const c of PORCH_CARS) expect(whereabouts(c.id)!.y, c.id).toBe(Math.max(APRON, pavedHeight(c.x, c.z)));
});

test("the cabin floor the driver's feet stand on is the floor of each model", async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
  for (const spec of CAR_SPECS) {
    const doc = await io.read(join(dir, `${spec.id}-v1.glb`)), x = spec.seatDriver[0], z = .2, at = new Matrix4(), heights: number[] = [];
    for (const n of doc.getRoot().listNodes()) n.getMesh()?.listPrimitives().filter((q) => q.getMaterial()?.getName() === "INTERIOR").forEach((q) => {
      at.fromArray(n.getWorldMatrix());
      const position = q.getAttribute("POSITION")!, index = q.getIndices()!, corner = (i: number) => new Vector3().fromArray(position.getElement(index.getScalar(i), [])).applyMatrix4(at);
      for (let i = 0; i < index.getCount(); i += 3) {
        const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)], d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
        if (Math.abs(d) < 1e-9) continue;
        const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / d, v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / d;
        if (u >= 0 && v >= 0 && u + v <= 1) heights.push(u * a.y + v * b.y + (1 - u - v) * c.y);
      }
    });
    expect(Math.abs(Math.min(...heights) - CABIN_FLOOR[spec.id]), spec.id).toBeLessThan(.012);
  }
});
