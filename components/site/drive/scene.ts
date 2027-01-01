import {
  AmbientLight, BufferAttribute, BufferGeometry, Color, FogExp2, Group, HalfFloatType, HemisphereLight, Mesh, MeshStandardMaterial, NeutralToneMapping, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Points,
  Scene, SphereGeometry, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, type Object3D,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildCity, ribbon, WATER, type Board, type Picture } from "./city";
import { createLight, dome, glows, lakeShader, patch, roadShader } from "./light";
import { boardAt, clamp, CITY_END, FIRST_BOARD, HALF_ROAD, heading, journey, LANE, LEGS, mix, onRoad, PAVEMENT, ROAD_END, SHOP, skyAt, smooth, STOPS, type Shot } from "./route";

export type { Picture };
export type Frame = { at: number; seconds: number; time: number; speed: number; pointer: { x: number; y: number }; pictures: readonly number[]; /** 0–1: the opening glide, 1 when it is over. */ entry: number; /** The hoarding the camera flies into, and how far it has come. */ into: { board: number; t: number } };
/** 2: reflections and glow. 1: glow. 0: plain. */
export type Tier = 0 | 1 | 2;
export type DriveScene = { size(width: number, height: number, ratio: number): void; draw(frame: Frame): void; tier(next: Tier): void; warm(): Promise<void>; dispose(): void };

const CAR = "/models/vehicles/hill-wagon-near-v1.glb", TRAFFIC = ["estate", "compact-suv", "town-saloon", "people-carrier"].map((name) => `/models/vehicles/${name}-lod-v1.glb`);
/** Lets the page answer to clicks and scrolling between two pieces of setup. */
const breathe = () => new Promise<void>((done) => setTimeout(done, 0));

/** One mesh per passing car: they are small, so their parts do not need to move. */
function flatten(model: Object3D, paint: number) {
  const parts: BufferGeometry[] = [], tone = new Color();
  model.updateMatrixWorld(true);
  model.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const from = node.geometry as BufferGeometry, name = (node.material as MeshStandardMaterial).name, part = new BufferGeometry();
    for (const key of ["position", "normal"]) { const a = from.attributes[key], values = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) values.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3); part.setAttribute(key, new BufferAttribute(values, 3)); }
    if (name === "PAINT") tone.setHex(paint); else if (name === "METAL") tone.setHex(0x4a4e52); else if (name === "LAMP_HEAD") tone.setRGB(4, 3.5, 2.6); else if (name === "LAMP_TAIL") tone.setRGB(1.6, .06, .03); else tone.setHex(0x090a0c);
    const colors = new Float32Array(from.attributes.position.count * 3); for (let i = 0; i < colors.length; i += 3) colors.set([tone.r, tone.g, tone.b], i);
    part.setAttribute("color", new BufferAttribute(colors, 3)); part.setIndex([...(from.index!.array as Uint16Array)]);
    parts.push(part.applyMatrix4(node.matrixWorld));
  });
  return mergeGeometries(parts);
}

export async function createScene(canvas: HTMLCanvasElement, sets: readonly (readonly Picture[])[]): Promise<DriveScene> {
  const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false });
  renderer.toneMapping = NeutralToneMapping; renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production"; renderer.info.autoReset = false;
  const scene = new Scene(), camera = new PerspectiveCamera(38, 1.6, .3, 3200), light = createLight(), fog = new FogExp2(0x223344, .0026);
  scene.fog = fog; camera.layers.enable(1);
  const back = new Mesh(new SphereGeometry(1, 24, 16), dome(light)); back.frustumCulled = false; back.renderOrder = -1; scene.add(back);
  await breathe();
  const { world, boards, glow } = await buildCity(light, sets, breathe);
  scene.add(world);

  // Road and lake mirror the world above them. They sit on their own layer, so they do not draw each other.
  const mirror = (geometry: BufferGeometry, shader: typeof roadShader, y: number, scale: number) => {
    const plane = new Reflector(geometry, { textureWidth: 64, textureHeight: 64, clipBias: .02, multisample: 0, shader });
    patch(plane.material as never, light);
    plane.rotation.x = -Math.PI / 2; plane.position.y = y; plane.layers.set(1); plane.frustumCulled = false;
    (plane as unknown as { getReflectionCamera(c: PerspectiveCamera): PerspectiveCamera }).getReflectionCamera(camera).layers.set(0);
    scene.add(plane);
    return { plane, scale, uniforms: (plane.material as unknown as { uniforms: Record<string, { value: number }> }).uniforms, reflect: plane.onBeforeRender };
  };
  const water = new PlaneGeometry(2600, 1400, 1, 1); water.translate(0, 460, 0); water.setAttribute("along", new BufferAttribute(new Float32Array(8), 2));
  const road = mirror(ribbon(-110, ROAD_END, -HALF_ROAD, HALF_ROAD, 0, true), roadShader, .01, .5), lake = mirror(water, lakeShader, WATER, .4);

  // Car
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [own, ...others] = await Promise.all([CAR, ...TRAFFIC].map(async (url) => (await loader.loadAsync(url)).scene));
  await breathe();
  const car = new Group(), body = new Group(), wheels: Object3D[] = [];
  for (const part of [...own.children]) if (part.name.startsWith("wheel")) { wheels.push(part); car.add(part); } else body.add(part);
  car.add(body); car.rotation.order = "YXZ"; for (const wheel of wheels) wheel.rotation.order = "YXZ";
  const lampsOn: MeshStandardMaterial[] = [];
  own.updateMatrixWorld();
  car.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const m = node.material as MeshStandardMaterial;
    if (m.name === "PAINT") { m.color.setHex(0xb23314); m.roughness = .3; m.metalness = .25; m.envMapIntensity = 1.5; }
    if (m.name === "METAL") { m.color.setHex(0x5d6266); m.roughness = .38; }
    if (m.name === "GLASS") { m.color.setHex(0x07090b); m.roughness = .06; m.transparent = false; m.envMapIntensity = 1.6; }
    if (m.name === "LAMP_TAIL") { m.emissive.setHex(0xff1a08); lampsOn.push(m); }
    if (m.name === "LAMP_HEAD") { m.emissive.setHex(0xffe2b0); lampsOn.push(m); }
  });
  scene.add(car);
  const spots = new BufferGeometry(); // car lights, own and oncoming
  const MANY = 9, spotAt = new Float32Array((4 + MANY * 2) * 3), spotSize = new Float32Array((4 + MANY * 2) * 4), spotTone = new Float32Array((4 + MANY * 2) * 3);
  for (let i = 0; i < 4 + MANY * 2; i++) { const tail = i < 2; spotSize[i * 4] = tail ? 1.5 : i < 4 ? 1.6 : 1.9; spotTone.set(tail ? [1, .07, .03] : [1, .86, .62], i * 3); }
  spots.setAttribute("position", new BufferAttribute(spotAt, 3)); spots.setAttribute("glow", new BufferAttribute(spotSize, 4)); spots.setAttribute("color", new BufferAttribute(spotTone, 3));
  const beams = new Points(spots, glows(light)); beams.frustumCulled = false; scene.add(beams);

  const plain = new MeshStandardMaterial({ vertexColors: true, roughness: .34, metalness: .1 });
  const shapes = others.map((model, i) => flatten(model, [0xd9d6cc, 0x20466b, 0x7d8489, 0xe8e4da][i]));
  const traffic = Array.from({ length: MANY }, (_, i) => { const mesh = new Mesh(shapes[i % shapes.length], plain); scene.add(mesh); return { mesh, from: i * 46 + (i % 3) * 9 }; });

  // Light on the cars: two real lamps follow the nearest street lamps, so highlights slide over the paint.
  const passing = [0, 1, 2, 3].map(() => { const lamp = new PointLight(0xffa550, 0, 24, 1.7); scene.add(lamp); return lamp; });
  const air = new HemisphereLight(0xffffff, 0x222222, 1), fill = new AmbientLight(0xffffff, .1); scene.add(air, fill);
  const maker = new PMREMGenerator(renderer), studio = new Scene(), studioSky = new Mesh(back.geometry, back.material); studioSky.frustumCulled = false; studio.add(studioSky);
  const paintSky = (z: number) => { const s = skyAt(z); light.uTop.value.fromArray(s.top); light.uMid.value.fromArray(s.mid); light.uLow.value.fromArray(s.low); light.uGlow.value.fromArray(s.glow); light.uNight.value = s.night; return s; };
  const rooms = [34, 600, 1210].map((z) => { paintSky(z); const target = maker.fromScene(studio, .02, .1, 10); return { z, target }; });
  maker.dispose();
  await breathe();

  const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 }), composer = new EffectComposer(renderer, target);
  const bloom = new UnrealBloomPass(new Vector2(4, 4), .4, .7, .95);
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass());

  let quality: Tier = 2, width = 1, height = 1, tall = false, spin = 0, turnSeen = 0;
  const place = new Vector3(), look = new Vector3(), a = new Vector3(), b = new Vector3();
  const set = (v: Vector3, z: number, d: number, y: number) => { const [x, at] = onRoad(z, d); return v.set(x, y, at); };
  /** Where the camera stands and looks at one stop, and how far the picture moves aside for the words. */
  const poseFor = (i: number, z: number, p: Vector3, l: Vector3) => {
    const stop = STOPS[i];
    if (tall && stop.kind === "start") { set(p, z - 13.5, 5, 2.5); set(l, z + 26, 2.2, 5.6); return 0; }
    if (stop.kind === "start") { set(p, z - 8.4, 6, 1.25); set(l, z + 26, 1.2, 7.4); return tall ? 0 : .13; }
    if (tall && stop.kind === "skills") { set(p, z - 13, 4.4, 2.4); set(l, z + 30, .6, 3.4); return 0; }
    if (stop.kind === "skills") { set(p, z - 9.5, 5.6, 1.8); set(l, z + 30, .4, 5.4); return tall ? 0 : .18; }
    if (stop.kind === "pylon") { set(p, z - 12, tall ? 1 : -2.4, 1.5); set(l, z + 40, tall ? 1.5 : -1, tall ? 10 : 15); return tall ? 0 : .13; }
    if (stop.kind === "shop") { set(p, z - (tall ? 9 : 5), -8.4, 2.1); set(l, SHOP.z, HALF_ROAD + PAVEMENT, tall ? 3.4 : 4); return tall ? 0 : -.17; }
    if (stop.kind === "light") { set(p, z - 13, tall ? 1.6 : -2, 3.2); set(l, z + 40, 2, 5); return 0; }
    // The car stands in line with the hoarding: near and large on one side of the road, further off on the other.
    const board = boardAt(stop), left = stop.side > 0;
    set(p, z - (left ? 14.6 : 5.2), left ? -11 : 11.2, left ? 2 : 1.75); set(l, board.z, board.d, tall ? 7.2 : left ? 6.4 : 6.1);
    return tall ? 0 : -stop.side * .185;
  };

  let lens = 38;
  /** Camera on the way between two stops. */
  const travel = (shot: Shot, z: number, p: Vector3, l: Vector3) => {
    if (shot === "low") { set(p, z - 8.8, tall ? 1.4 : .4, 1.15); set(l, z + 20, 1, 3.4); }
    else if (shot === "left") { set(p, z - 6.6, 6.5, 1.7); set(l, z + 12, -1.5, 2.6); }
    else if (shot === "right") { set(p, z - 7.4, -5.4, 1.9); set(l, z + 11, 5, 3); }
    else if (shot === "drone") { set(p, z - 23, -1.5, 10.5); set(l, z + 9, 1.4, 2.4); }
    else { set(p, z - 10.8, 1, 3.1); set(l, z + 15, .6, 2.5); }
  };
  const pose = (at: number, frame: Frame) => {
    const { z: road, hold, stop, from } = journey(at);
    // The car rolls in while the camera comes down from the lake.
    const down = smooth(0, 1, frame.entry), z = road - (1 - down) * 26;
    const shift = poseFor(stop, z, a, b) * hold * down;
    camera.fov = lens * (STOPS[stop].kind === "board" && !tall ? mix(1, .8, hold) : 1);
    travel(LEGS[from], z, place, look);
    place.lerp(a, hold); look.lerp(b, hold);
    if (down < 1) {
      a.set(tall ? 34 : 62, tall ? 7 : 5, -62); b.set(tall ? 0 : 22, 17, 92);
      const early = 1 - (1 - down) ** 1.6;
      place.lerpVectors(a, place, early); place.y += Math.sin(down * Math.PI) * (tall ? 1.5 : 9); look.lerpVectors(b, look, down);
    }
    const board = frame.into.t > 0 ? boards[frame.into.board] : undefined, dive = board ? smooth(0, 1, frame.into.t) : 0;
    if (board) {
      const tan = Math.tan(camera.fov * Math.PI / 360), away = Math.min(board.height / 2 / tan, board.width / 2 / (tan * camera.aspect)) * .92;
      place.lerp(a.copy(board.at).addScaledVector(board.facing, away), dive); look.lerp(board.at, Math.min(1, dive * 1.5));
    }
    camera.position.copy(place); camera.up.set(0, 1, 0); camera.lookAt(look);
    camera.rotateY(-frame.pointer.x * .035 * (1 - dive)); camera.rotateX(-frame.pointer.y * .02 * (1 - dive));
    const lift = tall ? height * (STOPS[stop].kind === "light" ? .15 * (1 - hold) : mix(.1, .2, hold)) * down : 0;
    camera.setViewOffset(width, height, -shift * width * (1 - dive), lift * (1 - dive), width, height);
    return z;
  };

  const draw = (given: Frame) => {
    // Development only: scripts/drive-stills.mjs photographs the first frame of the entry, or any other view.
    const view = process.env.NODE_ENV !== "production" ? canvas.dataset.view : undefined, frame = view === "entry" ? { ...given, entry: 0 } : given;
    const at = clamp(frame.at, 0, STOPS.length - 1), z = pose(at, frame), s = paintSky(z), turn = heading(z);
    light.uTime.value = frame.time;
    if (view && view !== "entry") {
      const [px, py, pz, lx, ly, lz, wide] = view.split(",").map(Number);
      camera.clearViewOffset(); camera.fov = wide || camera.fov; camera.position.set(px, py, pz); camera.lookAt(lx, ly, lz); camera.updateProjectionMatrix();
    }
    // Lights of the world
    fog.color.copy(light.uLow.value).lerp(light.uMid.value, .55);
    air.color.copy(light.uTop.value).lerp(light.uMid.value, .5); air.groundColor.copy(light.uLow.value).multiplyScalar(.4); air.intensity = mix(3.4, 1.6, s.night); fill.intensity = mix(.5, .1, s.night);
    const room = rooms[z < 300 ? 0 : z < 790 ? 1 : 2];
    if (scene.environment !== room.target.texture) scene.environment = room.target.texture;
    scene.environmentIntensity = mix(.8, 1, s.night);
    renderer.toneMappingExposure = mix(1.2, 1.12, s.night);
    // Car
    const [x, zz] = onRoad(z, LANE);
    car.position.set(x, 0, zz); car.rotation.y = turn; light.uCar.value.set(x, 0, zz); light.uTurn.value = turn;
    spin += frame.speed * frame.seconds / .36; turnSeen = mix(turnSeen, clamp((heading(z + 7) - turn) * 2.4, -.5, .5), .2);
    for (const wheel of wheels) { wheel.rotation.x = spin; if (wheel.name.startsWith("wheel_f")) wheel.rotation.y = turnSeen; }
    const moving = Math.min(1, Math.abs(frame.speed) / 14);
    body.position.y = Math.sin(frame.time * 11) * .006 * moving + Math.sin(frame.time * 2.1) * .003; body.rotation.x = -clamp(frame.speed / 60, -.02, .02); body.rotation.z = turnSeen * .05 * moving;
    for (const m of lampsOn) m.emissiveIntensity = (m.name === "LAMP_TAIL" ? 1.1 : 2.4) * Math.max(.12, s.night);
    [[.62, 1, -2.05], [-.62, 1, -2.05], [.6, .85, 2.2], [-.6, .85, 2.2]].forEach(([dx, y, dz], i) => { const [px, pz] = [x + dx * Math.cos(turn) + dz * Math.sin(turn), zz - dx * Math.sin(turn) + dz * Math.cos(turn)]; spotAt.set([px, y, pz], i * 3); });
    // Oncoming traffic
    const span = MANY * 46 + 30, start = z - 70;
    traffic.forEach(({ mesh, from }, i) => {
      const way = start + ((((from - frame.time * 10.5 - start) % span) + span) % span), [tx, tz] = onRoad(way, -LANE), on = way > -100 && way < CITY_END + 160, t = heading(way) + Math.PI;
      mesh.visible = on && (tx - camera.position.x) ** 2 + (tz - camera.position.z) ** 2 > 16; mesh.position.set(tx, 0, tz); mesh.rotation.y = t;
      for (const k of [0, 1]) { const dx = k ? .6 : -.6; spotAt.set(on ? [tx + dx * Math.cos(t) + 2.25 * Math.sin(t), .72, tz - dx * Math.sin(t) + 2.25 * Math.cos(t)] : [0, -500, 0], (4 + i * 2 + k) * 3); }
    });
    spots.attributes.position.needsUpdate = true;
    const first = Math.floor((zz - 14) / 28) * 28 + 14;
    passing.forEach((lamp, i) => { const lz = first + (i > 1 ? 28 : 0), [lx, lzz] = onRoad(lz, i % 2 ? 6.6 : -6.6); lamp.position.set(lx, 7.2, lzz); lamp.intensity = lz > CITY_END ? 0 : 150 * s.night; });
    boards.forEach((board: Board, i) => {
      const near = Math.abs(at - (i + FIRST_BOARD)) < 1.7;
      if (near || at > i + FIRST_BOARD - 2) board.load();
      board.show(frame.pictures[i] ?? 0); if (near) board.step(frame.seconds);
    });
    lake.plane.visible = z < 300; road.plane.visible = camera.position.y > 0;
    const reflecting = quality === 2;
    road.plane.onBeforeRender = reflecting ? road.reflect : () => {}; lake.plane.onBeforeRender = reflecting ? lake.reflect : () => {};
    road.uniforms.uMirror.value = lake.uniforms.uMirror.value = reflecting ? 1 : 0;
    renderer.info.reset();
    bloom.enabled = quality > 0; composer.render();
    if (process.env.NODE_ENV !== "production" || canvas.dataset.debug) canvas.dataset.calls = `${renderer.info.render.calls} ${renderer.info.render.triangles}`;
  };

  const size = (w: number, h: number, r: number) => {
    width = w; height = h; tall = w / h < .95;
    camera.aspect = w / h; lens = camera.fov = tall ? 50 : w / h < 1.4 ? 46 : 38;
    renderer.setPixelRatio(r); renderer.setSize(w, h, false); composer.setPixelRatio(r); composer.setSize(w, h);
    bloom.setSize(w * r / 2, h * r / 2);
    for (const { plane, scale } of [road, lake]) plane.getRenderTarget().setSize(Math.round(w * Math.min(r, 1.25) * scale), Math.round(h * Math.min(r, 1.25) * scale));
    ((glow.material as unknown as { uniforms: { uPixels: { value: number } } }).uniforms.uPixels).value = ((beams.material as unknown as { uniforms: { uPixels: { value: number } } }).uniforms.uPixels).value = h * r / (2 * Math.tan(camera.fov * Math.PI / 360));
  };
  return {
    size, draw,
    tier(next) { quality = next; },
    async warm() {
      // Shaders differ between canvas and render target, so they are prepared for the one that is used, a few objects at a time.
      renderer.setRenderTarget(target);
      const parts = [...scene.children, ...world.children].filter((part) => part !== world);
      for (const part of parts) { await renderer.compileAsync(part, camera, scene); await breathe(); }
      // The first use of a shader asks the graphics process for its inputs and waits. Better now than in the middle of the drive.
      for (const program of renderer.info.programs ?? []) { (program as unknown as { getUniforms(): unknown; getAttributes(): unknown }).getUniforms(); (program as unknown as { getAttributes(): unknown }).getAttributes(); await breathe(); }
      renderer.setRenderTarget(null);
    },
    dispose() {
      // three.js shares one lighting table between all renderers and never lets go of a renderer that used it. Freeing the
      // table does, and the next renderer uploads it again. Without this every visit keeps its whole page in memory.
      for (const m of [plain, ...lampsOn]) (renderer.properties.get(m) as { uniforms?: { dfgLUT?: { value?: { dispose(): void } | null } } }).uniforms?.dfgLUT?.value?.dispose();
      scene.traverse((node) => { if (node instanceof Mesh || node instanceof Points) { node.geometry.dispose(); for (const m of [node.material].flat()) m.dispose(); } if ("isInstancedMesh" in node) (node as unknown as { dispose(): void }).dispose(); });
      for (const { plane } of [road, lake]) plane.dispose();
      for (const { target: room } of rooms) room.dispose();
      composer.dispose(); bloom.dispose(); target.dispose(); renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
