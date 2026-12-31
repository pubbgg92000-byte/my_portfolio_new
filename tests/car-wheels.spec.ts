import { expect, test } from "@playwright/test";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Box3, type BufferGeometry, Matrix4, type Object3D, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { APRON, CABIN_FLOOR, CAR_SPECS, PORCH_CARS, whereabouts } from "../components/world/garage";
import { pavedHeight } from "../components/world/layout";
import { newBody, STEP as DRIVE_STEP, stepDrive } from "../components/world/traffic-drive-physics";
import { AmbientTraffic, STEP } from "../components/world/traffic-sim";
import { bakeVehicle, plainWheel, turnWheel } from "../components/world/traffic-vehicles";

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
    const turn = turnWheel(new Matrix4(), hub, .1, 1), middle = turn.elements[12], home = new Matrix4().makeTranslation(-hub[0], -hub[1], -hub[2]);
    node.traverse((n) => n.getMesh()?.listPrimitives().filter((q) => q.getMaterial()?.getName() === "METAL").forEach((q) => {
      at.fromArray(n.getWorldMatrix()).premultiply(home).premultiply(turn);
      const position = q.getAttribute("POSITION")!, index = q.getIndices()!;
      const corner = (i: number) => p.fromArray(position.getElement(index.getScalar(i), [])).applyMatrix4(at).clone();
      for (let i = 0; i < index.getCount(); i += 3) {
        const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)], size = b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
        sum += size * ((a.x + b.x + c.x) / 3 - middle) * Math.sign(hub[0]); area += size;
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

test("every car has four wheels of its own that turn about their own hubs, as the game puts it together", async () => {
  await MeshoptDecoder.ready;
  Object.assign(globalThis, { self: globalThis });
  const files = readdirSync(dir).filter((f) => f.endsWith(".glb") && !/retro/.test(f));
  for (const file of files) {
    const data = readFileSync(join(dir, file)), loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const { scene } = await new Promise<{ scene: Object3D }>((done, fail) => loader.parse(data.buffer.slice(data.byteOffset, data.byteOffset + data.length) as ArrayBuffer, "", done, fail));
    const { wheels } = bakeVehicle(scene);
    expect(wheels.length, file).toBe(4);
    wheels.forEach((w, i) => {
      const box = new Box3();
      w.parts.forEach(({ geometry }) => { geometry.computeBoundingBox(); box.union(geometry.boundingBox!); });
      const size = box.getSize(new Vector3());
      // One wheel is about as long as it is high; a front and a rear one together are as long as the car.
      expect(size.z, `${file} wheel ${i}`).toBeLessThan(size.y * 1.15);
      expect(size.y, `${file} wheel ${i}`).toBeLessThan(.9);
      expect(w.hub[1], `${file} wheel ${i}`).toBeLessThan(.45);
      expect(Math.sign(w.hub[2]), `${file} wheel ${i} is in ${i < 2 ? "front" : "the rear"}`).toBe(i < 2 ? 1 : -1);
    });
  }
});

test("no front tyre stands out of the bodywork, however far it is turned", async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder }), at = new Matrix4();
  const files = readdirSync(dir).filter((f) => f.endsWith(".glb"));
  expect(files.length).toBeGreaterThan(30);
  for (const file of files) {
    const nodes = (await io.read(join(dir, file))).getRoot().listNodes(), wheels = nodes.filter((n) => /^wheel_f[lr]$/.test(n.getName()));
    const wheelOf = (n: (typeof nodes)[number] | null): string => !n ? "" : /^wheel_/.test(n.getName()) ? n.getName() : wheelOf(n.getParentNode());
    const points = (ok: (wheel: string) => boolean) => nodes.filter((n) => n.getMesh() && ok(wheelOf(n))).flatMap((n) => { at.fromArray(n.getWorldMatrix()); return n.getMesh()!.listPrimitives().flatMap((q) => { const p = q.getAttribute("POSITION")!; return Array.from({ length: p.getCount() }, (_, i) => new Vector3().fromArray(p.getElement(i, [])).applyMatrix4(at)); }); });
    const body = points((w) => !w);
    expect(wheels.length, file).toBe(2);
    for (const wheel of wheels) {
      const hub = wheel.getWorldTranslation(), side = Math.sign(hub[0]), r = hub[1], home = new Matrix4().makeTranslation(-hub[0], -hub[1], -hub[2]);
      const arch = Math.max(...body.filter((p) => Math.abs(p.z - hub[2]) < r * 1.5 && p.y > r - .1 && p.y < r * 2.25).map((p) => p.x * side)), tyre = points((w) => w === wheel.getName());
      // .49 is the most a car in traffic turns its wheels; the one you drive shows less.
      for (const steer of [-.49, -.41, -.2, 0, .2, .41, .49]) {
        const m = turnWheel(new Matrix4(), hub, steer, 0).multiply(home), out = Math.max(...tyre.map((p) => p.clone().applyMatrix4(m).x * side));
        expect(out - arch, `${file} ${wheel.getName()} at ${steer}`).toBeLessThan(.02);
      }
    }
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

/** Which way the front of a wheel points, as a heading: 0 is +z, and more is towards +x, like the heading of a car. */
const pointing = (steer: number) => { const m = turnWheel(new Matrix4(), [0, 0, 0], steer, 0), d = new Vector3(0, 0, 1).applyMatrix4(m); return Math.atan2(d.x, d.z); };

test("the front wheels of the car you drive point the way it turns, forwards and in reverse", () => {
  const open = { resolve: (x: number, z: number): [number, number] => [x, z], blocked: () => false };
  for (const throttle of [1, -1]) for (const steer of [-1, 1]) {
    const b = newBody(0, 0, 0);
    for (let t = 0; t < 1.5; t += DRIVE_STEP) stepDrive(b, { throttle, steer: 0, handbrake: false }, DRIVE_STEP, open);
    const from = b.heading;
    for (let t = 0; t < .6; t += DRIVE_STEP) stepDrive(b, { throttle, steer, handbrake: false }, DRIVE_STEP, open);
    // D (steer 1) points the wheels to the right, which is a smaller heading; in reverse the nose then swings to the left.
    expect(Math.sign(pointing(b.steer))).toBe(-steer);
    expect(Math.sign(b.heading - from)).toBe(-steer * throttle);
  }
});

test("the front wheels of the traffic point the way each car turns", () => {
  // A car may sound its horn. The stand-in goes again below: other test files share this process.
  const page = globalThis as unknown as { window?: unknown }; page.window = { dispatchEvent: () => true };
  const sim = new AmbientTraffic({ cars: Array.from({ length: 12 }, (_, k) => ({ tag: k, length: 4.6, width: 1.9, wheelbase: 2.8, wheelRadius: .35, accel: 1.8, headway: 1, v0: 10 })), seed: 11 });
  const before = sim.cars.map((c) => c.heading), turned = { left: 0, right: 0 }; let wrong = 0;
  for (let t = 0; t < 240; t += STEP) {
    sim.update(STEP);
    sim.cars.forEach((c, i) => {
      // Backing out of a bay the nose swings the other way, so only cars that go forwards count.
      const d = Math.atan2(Math.sin(c.heading - before[i]), Math.cos(c.heading - before[i])); before[i] = c.heading;
      if (c.v < .5 || Math.abs(c.steer) < .05 || Math.abs(d) < 1e-4 || Math.abs(d) > .1) return;
      turned[d > 0 ? "left" : "right"]++; if (Math.sign(d) !== Math.sign(pointing(c.steer))) wrong++;
    });
  }
  delete page.window;
  expect(Math.min(turned.left, turned.right)).toBeGreaterThan(200); expect(wrong / (turned.left + turned.right)).toBeLessThan(.02);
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
    const doc = await io.read(join(dir, `${spec.id}-v2.glb`)), x = spec.seatDriver[0], z = .2, at = new Matrix4(), heights: number[] = [];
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
