"use client";

import { useAnimations, useGLTF } from "@react-three/drei";
import { type ThreeElements, useFrame } from "@react-three/fiber";
import { type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { jumpWatch } from "./fly-in";
import { insideHall } from "./layout";
import { isPhone } from "./quality";
import { useDispose } from "./use-dispose";
import { BatchedMesh, Box3, BufferAttribute, BufferGeometry, Color, Group, Matrix4, Mesh, MeshStandardMaterial, type Object3D, SRGBColorSpace, type Texture, Vector2, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";

const WORLD = "/models/world";
export const MODEL_URLS = {
  robot: "/models/studio/robot.glb",
  sedan: "/models/studio/sedan.glb",
  museum: `${WORLD}/museum-v2.glb`,
  island: `${WORLD}/island-v3.glb`,
  "city-block": `${WORLD}/city-block.glb`,
  "simple-building": `${WORLD}/simple-building.glb`,
  "tower-building": `${WORLD}/tower-building.glb`,
  office: `${WORLD}/office.glb`,
  mountain: `${WORLD}/mountain.glb`,
  tree: `${WORLD}/tree.glb`,
  turbine: `${WORLD}/turbine.glb`,
  plane: `${WORLD}/plane.glb`,
  helicopter: `${WORLD}/helicopter-v3.glb`,
  /** The one in the air, which nobody sees from close by. */
  "helicopter-air": `${WORLD}/helicopter-lite-v2.glb`,
  train: `${WORLD}/train.glb`,
  bird: `${WORLD}/bird.glb`,
  hummingbird: `${WORLD}/hummingbird.glb`,
  "flying-bird": `${WORLD}/flying-bird-v2.glb`,
  "bird-monster": `${WORLD}/bird-monster.glb`,
  stag: "/models/animals/stag-v1.glb",
  doe: "/models/animals/doe-v1.glb",
  dog: "/models/animals/dog-v1.glb",
  "food-stand": `${WORLD}/food-stand.glb`,
  staircase: `${WORLD}/staircase.glb`,
  sweeper: `${WORLD}/sweeper.glb`,
  "biped-robot": `${WORLD}/biped-robot.glb`,
  "loft-16": `${WORLD}/loft-16-v2.glb`,
  "loft-15": `${WORLD}/loft-15-v2.glb`,
  "loft-18": `${WORLD}/loft-18.glb`,
  "interior-14": `${WORLD}/interior-14.glb`,
  "art-poplars": `${WORLD}/art-poplars-v3.glb`,
  "fountain-sim": `${WORLD}/fountain-sim.glb`,
  "concept-car": "/models/vehicles/concept-car-v1.glb",
  "retro-car": `${WORLD}/retro-car.glb`,
  boulder: `${WORLD}/boulder-v1.glb`,
  "fire-pit": `${WORLD}/fire-pit-v1.glb`,
  "picnic-table": `${WORLD}/picnic-table-v1.glb`,
} as const;

export type ModelName = keyof typeof MODEL_URLS;

/** Copies for phones with about half the triangles or fewer, made by scripts/simplify-model.mjs. */
const LITE_URLS: Partial<Record<ModelName, string>> = {
  helicopter: `${WORLD}/helicopter-lite-v2.glb`,
  plane: `${WORLD}/plane-lite-v1.glb`,
  museum: `${WORLD}/museum-lite-v1.glb`,
};

type Rotor = { node: string; axis: "x" | "y" | "z"; rate: number };
const ROTORS: readonly Rotor[] = [{ node: "rotor", axis: "y", rate: 1 }, { node: "tail_rotor", axis: "x", rate: 1.6 }];
/**
 * Per-model clean-up for downloads that ship extra scenery.
 * drop: material or node names to remove before measuring (e.g. a baked sky dome).
 * far: a still model with many materials. Beyond this many metres it is drawn as one mesh with its colours kept per corner.
 * That mesh also throws the shadow from close by, in place of all the parts.
 * small: tiny parts by material name, with their rough size in metres. They cast no shadow and are skipped when far off.
 * groundY: source-space height that should sit at the model's origin instead of its lowest point.
 * spin: the node that turns about its own middle, along the model's z (a propeller). The rest of the model stays one still copy.
 * rotors: nodes with their hub at their own origin. Each turns about one of its axes, `rate` times as fast as `spin`.
 * box: known source-space size/centre, for rigs whose measured bounds are unreliable.
 */
const MODEL_FIXES: Partial<Record<ModelName, { drop?: RegExp; spin?: string; rotors?: readonly Rotor[]; small?: { material: RegExp; size: number }; far?: number; groundY?: number; box?: { size: [number, number, number]; centre: [number, number, number] } }>> = {
  island: { drop: /skybox/i, groundY: 0.2, box: { size: [61, 11, 61], centre: [0, 0, 0] } },
  museum: { drop: /^material$/, groundY: 0 },
  "bird-monster": { small: { material: /eye/i, size: .3 } },
  "fountain-sim": { drop: /^hShape$/ },
  helicopter: { rotors: ROTORS },
  "helicopter-air": { rotors: ROTORS },
  // Stray cubes far from the aircraft made it measure three times too long, so it came out small and hung in the air.
  plane: { drop: /^pCube12_/, spin: "polySurface171", groundY: -.01, far: 36 }, // wheels, not the propeller blur that reaches lower
};

/** Bounds are measured once per source scene; skinned meshes make this expensive. */
const bounds = new WeakMap<Object3D, { size: Vector3; centre: Vector3; minY: number }>();
function measure(source: Object3D, copy: Object3D) {
  let entry = bounds.get(source);
  if (!entry) {
    copy.updateMatrixWorld(true);
    const box = new Box3().setFromObject(copy, true);
    entry = { size: box.getSize(new Vector3()), centre: box.getCenter(new Vector3()), minY: box.min.y };
    bounds.set(source, entry);
  }
  return entry;
}

/**
 * Downloads often split one material over dozens of meshes, and each costs a draw call (twice with
 * shadows). Static models are merged once per source into one mesh per material and shared.
 */
/** Copies geometry to plain floats: compressed downloads store small integers, which clip when baked. */
export function toFloat(source: BufferGeometry) {
  const geometry = new BufferGeometry();
  for (const [name, a] of Object.entries(source.attributes)) {
    const data = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) data[i * a.itemSize + k] = a.getComponent(i, k);
    geometry.setAttribute(name, new BufferAttribute(data, a.itemSize));
  }
  if (source.index) geometry.setIndex(Array.from(source.index.array));
  return geometry;
}
/** Geometry with its placement applied. Mirrored parts get their triangles turned back the right way round. */
function baked(source: BufferGeometry, matrix: Matrix4) {
  const geometry = toFloat(source).applyMatrix4(matrix);
  if (matrix.determinant() < 0) {
    if (!geometry.index) geometry.setIndex(Array.from({ length: geometry.attributes.position.count }, (_, i) => i));
    const index = geometry.index!;
    for (let i = 0; i + 2 < index.count; i += 3) { const a = index.getX(i); index.setX(i, index.getX(i + 2)); index.setX(i + 2, a); }
  }
  return geometry;
}
/** Opaque, untextured materials differ only in colour and finish, so near-identical ones can share a mesh with vertex colours. */
function plainKey(mesh: Mesh) {
  const m = mesh.material as MeshStandardMaterial;
  if (m.type !== "MeshStandardMaterial" || m.transparent || m.alphaTest > 0 || m.vertexColors || mesh.geometry.attributes.color || !mesh.geometry.attributes.normal) return null;
  if (Object.values(m).some((v) => (v as { isTexture?: boolean } | null)?.isTexture)) return null;
  return ["plain", m.side, m.flatShading, m.roughness.toFixed(1), m.metalness.toFixed(1), m.emissive.getHex(), m.emissiveIntensity].join();
}
function plainPart(mesh: Mesh, matrix: Matrix4) {
  let geometry = baked(mesh.geometry, matrix);
  if (geometry.index) geometry = geometry.toNonIndexed();
  for (const name of Object.keys(geometry.attributes)) if (name !== "position" && name !== "normal") geometry.deleteAttribute(name);
  const count = geometry.attributes.position.count, colour = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) (mesh.material as MeshStandardMaterial).color.toArray(colour, i * 3);
  return geometry.setAttribute("color", new BufferAttribute(colour, 3));
}
const merged = new Map<string, Object3D>();
function mergeStatic(key: string, copy: Object3D) {
  const done = merged.get(key);
  if (done) return done.clone();
  copy.updateMatrixWorld(true);
  const groups = new Map<string, { mesh: Mesh; parts: BufferGeometry[]; sources: Mesh[] }>();
  const single: Mesh[] = [];
  const plain = new Map<string, Mesh[]>();
  let safe = true;
  copy.traverse((child) => {
    const mesh = child as Mesh;
    if ("isSkinnedMesh" in mesh || "isInstancedMesh" in mesh || "isPoints" in mesh || "isLine" in mesh) safe = false;
    if (!mesh.isMesh) return;
    if (Array.isArray(mesh.material) || Object.keys(mesh.geometry.morphAttributes).length) { single.push(mesh); return; }
    const finish = plainKey(mesh);
    if (finish) { plain.set(finish, [...(plain.get(finish) ?? []), mesh]); return; }
    const { attributes, index } = mesh.geometry;
    const signature = Object.keys(attributes).sort().map((name) => {
      const a = attributes[name];
      return `${name}:${a.itemSize}`;
    }).join();
    const id = `${mesh.material.uuid}|${Boolean(index) || mesh.matrixWorld.determinant() < 0}|${signature}`;
    const group = groups.get(id) ?? { mesh, parts: [], sources: [] };
    group.sources.push(mesh);
    groups.set(id, group);
  });
  if (!safe) return copy;
  const inverse = new Matrix4().copy(copy.matrixWorld).invert();
  const out = new Group();
  const add = (geometry: BufferGeometry, source: Mesh, matrix?: Matrix4) => {
    const mesh = new Mesh(geometry, source.material);
    mesh.name = source.name;
    if (matrix) { mesh.matrixAutoUpdate = false; mesh.matrix.copy(matrix); }
    out.add(mesh);
  };
  const local = (mesh: Mesh) => new Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
  for (const { mesh, sources } of groups.values()) {
    const geometry = sources.length > 1 ? mergeGeometries(sources.map((source) => baked(source.geometry, local(source)))) : null;
    if (geometry) add(geometry, mesh);
    else sources.forEach((source) => add(source.geometry, source, local(source)));
  }
  single.forEach((source) => add(source.geometry, source, local(source)));
  for (const sources of plain.values()) {
    if (sources.length === 1) { add(sources[0].geometry, sources[0], local(sources[0])); continue; }
    const material = (sources[0].material as MeshStandardMaterial).clone();
    material.color.set("#ffffff"); material.vertexColors = true;
    out.add(new Mesh(mergeGeometries(sources.map((source) => plainPart(source, local(source)))), material));
  }
  merged.set(key, out);
  return out.clone();
}

/** Reads a texture's colour at (u, v), or null when the picture cannot be read (compressed on the graphics card, or not loaded). */
function sampler(map: Texture) {
  const image = map.image as (CanvasImageSource & { width: number; height: number }) | undefined, size = 128;
  if (!image?.width || "isCompressedTexture" in map) return null;
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, size, size);
  const { data } = context.getImageData(0, 0, size, size), uv = new Vector2();
  return (u: number, v: number, into: Color) => {
    map.transformUv(uv.set(u, v));
    const x = Math.min(size - 1, Math.floor(uv.x * size)), y = Math.min(size - 1, Math.floor(uv.y * size)), i = (y * size + x) * 4;
    return into.setRGB(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, SRGBColorSpace);
  };
}
const distant = new Map<string, Mesh | null>();
/** Leaves the picture alone, but still throws a shadow. */
const ghost = new MeshStandardMaterial({ colorWrite: false, depthWrite: false });
/** The whole of a still model as one mesh, for when it is small in the picture: every corner keeps the colour it has close by. */
function distantCopy(key: string, still: Object3D) {
  const done = distant.get(key);
  if (done !== undefined) return done?.clone() ?? null;
  const parts: BufferGeometry[] = [], colour = new Color();
  still.updateMatrixWorld(true);
  const inverse = new Matrix4().copy(still.matrixWorld).invert();
  let whole = true;
  still.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) return;
    const material = mesh.material as MeshStandardMaterial;
    const read = material.map ? sampler(material.map) : null;
    if (Array.isArray(mesh.material) || !material.color || (material.map && !read)) { whole = false; return; }
    let part = baked(mesh.geometry, new Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
    if (part.index) part = part.toNonIndexed();
    if (!part.attributes.normal) part.computeVertexNormals();
    const { uv, color, position } = part.attributes, out = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      if (read && uv) read(uv.getX(i), uv.getY(i), colour); else colour.set("#ffffff");
      colour.multiply(material.color);
      if (material.vertexColors && color) colour.setRGB(colour.r * color.getX(i), colour.g * color.getY(i), colour.b * color.getZ(i));
      colour.toArray(out, i * 3);
    }
    for (const name of Object.keys(part.attributes)) if (name !== "position" && name !== "normal") part.deleteAttribute(name);
    parts.push(part.setAttribute("color", new BufferAttribute(out, 3)));
  });
  const geometry = whole && parts.length > 1 ? mergeGeometries(parts) : null;
  parts.forEach((part) => part.dispose());
  const mesh = geometry && new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .15 }));
  distant.set(key, mesh);
  return mesh?.clone() ?? null;
}

const turning = new Map<string, Object3D>();
/** Takes the turning part out of a model, as a shape of its own that turns about its middle (one mesh where the colours can be read). */
function takeTurning(key: string, copy: Object3D, node: string) {
  const part = copy.getObjectByName(node);
  if (!part) return null;
  copy.updateMatrixWorld(true);
  const done = turning.get(key);
  if (done) { part.removeFromParent(); return done.clone(); }
  const whole = new Group();
  whole.attach(part);
  const centre = new Box3().setFromObject(whole, true).getCenter(new Vector3());
  const shape = distantCopy(`${key}:${node}`, whole) ?? whole;
  shape.position.copy(centre).negate();
  const pivot = new Group();
  pivot.name = "turning"; pivot.position.copy(centre); pivot.add(shape);
  turning.set(key, pivot);
  return pivot.clone();
}

/**
 * A model with turning rotors as one draw call: hull and rotors share a material, and only the rotors' places change. Null when
 * they do not. `turn` puts the rotors where their nodes stand now.
 */
function oneDraw(hull: Object3D, rotors: readonly { part: Object3D }[]) {
  const pieces: { mesh: Mesh; at: Matrix4; part: Object3D | null }[] = [];
  for (const [whole, part] of [[hull, null], ...rotors.map(({ part }) => [part, part])] as [Object3D, Object3D | null][]) {
    whole.updateMatrixWorld(true);
    // A rotor's own matrix is left out: that is the one that turns.
    const inverse = part ? whole.matrixWorld.clone().invert() : new Matrix4();
    whole.traverse((o) => { if ((o as Mesh).isMesh) pieces.push({ mesh: o as Mesh, at: inverse.clone().multiply(o.matrixWorld), part }); });
  }
  const material = pieces[0]?.mesh.material, form = (g: BufferGeometry) => `${!!g.index} ${Object.keys(g.attributes).sort()}`;
  if (!material || Array.isArray(material) || pieces.some(({ mesh }) => mesh.material !== material || form(mesh.geometry) !== form(pieces[0].mesh.geometry))) return null;
  const count = (of: (g: BufferGeometry) => number) => pieces.reduce((n, { mesh }) => n + of(mesh.geometry), 0);
  const mesh = new BatchedMesh(pieces.length, count((g) => g.attributes.position.count), count((g) => g.index?.count ?? 0), material);
  mesh.perObjectFrustumCulled = false; mesh.sortObjects = false; mesh.receiveShadow = true;
  const ids = pieces.map((piece) => mesh.addInstance(mesh.addGeometry(piece.mesh.geometry))), matrix = new Matrix4();
  const turn = (all = false) => pieces.forEach(({ at, part }, i) => {
    if (part) { part.updateMatrix(); mesh.setMatrixAt(ids[i], matrix.multiplyMatrices(part.matrix, at)); } else if (all) mesh.setMatrixAt(ids[i], at);
  });
  turn(true); mesh.computeBoundingSphere();
  return { mesh, turn };
}

type ModelProps = Omit<ThreeElements["group"], "scale"> & {
  name: ModelName;
  /** Target height in metres. */
  height?: number;
  /** Target longest horizontal side in metres (used when height is not given). */
  length?: number;
  animation?: string | false;
  timeScale?: number;
  shadows?: boolean;
  tint?: string;
  /** Turning speed of the model's propeller or main rotor in radians a second. */
  spin?: number;
};

/** Loads a model, sits it on y=0, centres it and scales it to real-world metres. */
export function Model({ name, height, length, animation, timeScale = 1, shadows = false, tint, spin = 0, ...group }: ModelProps) {
  const { scene, animations } = useGLTF((isPhone() && LITE_URLS[name]) || MODEL_URLS[name]);
  const root = useRef<Group>(null);
  const { object, far, turn, rotors, batch, scale, offset } = useMemo(() => {
    let copy: Object3D = clone(scene);
    const fix = MODEL_FIXES[name];
    if (fix?.drop) {
      const unwanted: Object3D[] = [];
      copy.traverse((child) => {
        const material = (child as Mesh).material as { name?: string } | undefined;
        if (fix.drop!.test(child.name) || (material?.name && fix.drop!.test(material.name))) unwanted.push(child);
      });
      unwanted.forEach((child) => child.removeFromParent());
    }
    if (fix?.spin || fix?.rotors) measure(scene, copy); // with every part still on it
    const turn = fix?.spin ? takeTurning(name, copy, fix.spin) : null;
    turn?.traverse((o) => { o.castShadow = shadows; });
    const rotors = (fix?.rotors ?? []).flatMap(({ node, axis, rate }) => {
      const part = copy.getObjectByName(node);
      if (!part) return [];
      part.removeFromParent();
      part.traverse((o) => { o.castShadow = shadows; });
      return [{ part, axis, rate }];
    });
    if (animation === false || !animations.length) copy = mergeStatic(name, copy);
    copy.traverse((child: Object3D) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      const small = fix?.small && [mesh.material].flat().some((m) => fix.small!.material.test(m.name));
      mesh.castShadow = shadows && !small;
      if (small) mesh.userData.size = fix.small!.size;
      mesh.receiveShadow = true;
      for (const m of [mesh.material].flat()) m.forceSinglePass = true; // see-through two-sided parts would draw twice
      mesh.frustumCulled = !("isSkinnedMesh" in mesh);
      if (tint) {
        const material = (mesh.material as MeshStandardMaterial).clone();
        material.color = new Color(tint);
        mesh.material = material;
      }
    });
    const { size, centre, minY } = fix?.box
      ? { size: new Vector3(...fix.box.size), centre: new Vector3(...fix.box.centre), minY: 0 }
      : measure(scene, copy);
    const factor = height ? height / size.y : length ? length / Math.max(size.x, size.z) : 1;
    const still = animation === false || !animations.length;
    // Phones have few draw calls to spend, and no cast shadows, which would need the parts by themselves.
    const batch = rotors.length && still && !shadows && !tint && isPhone() ? oneDraw(copy, rotors) : null;
    return { object: copy, far: still && !tint && fix?.far ? { at: fix.far, mesh: null as Mesh | null, made: false } : null, turn, rotors, batch, scale: factor, offset: [-centre.x, -(fix?.groundY ?? minY), -centre.z] as const };
  }, [scene, animations, animation, name, height, length, shadows, tint]);

  useDispose(() => batch?.mesh.dispose(), [batch]);
  const { actions, names } = useAnimations(animations, root);
  useEffect(() => {
    if (animation === false || !names.length) return;
    const action = actions[animation ?? names[0]];
    action?.reset().play().setEffectiveTimeScale(timeScale);
    return () => { action?.stop(); };
  }, [actions, names, animation, timeScale]);

  // Far away the one-mesh copy takes over.
  useFrame(({ camera }, delta) => {
    if (turn && spin) turn.rotation.z += spin * Math.min(delta, .05);
    if (spin) for (const { part, axis, rate } of rotors) part.rotation[axis] += spin * rate * Math.min(delta, .05);
    if (spin) batch?.turn();
    if (!far || !root.current) return;
    const e = root.current.matrixWorld.elements, distance = Math.hypot(camera.position.x - e[12], camera.position.y - e[13], camera.position.z - e[14]);
    const away = distance > far.at * (object.visible ? 1.05 : .95);
    if (!far.made) {
      far.made = true; far.mesh = distantCopy(name, object);
      if (far.mesh) {
        far.mesh.castShadow = shadows; far.mesh.receiveShadow = true; far.mesh.userData.look = far.mesh.material; root.current.add(far.mesh);
        object.traverse((o) => { o.castShadow = false; });
      }
    }
    if (far.mesh) { far.mesh.material = away ? far.mesh.userData.look : ghost; far.mesh.visible = away || shadows; object.visible = !away; }
  });

  return (
    <group {...group}>
      <group scale={scale}>
        <group ref={root} position={offset}>
          <primitive object={batch?.mesh ?? object} />
          {turn && <primitive object={turn} />}
          {!batch && rotors.map(({ part }) => <primitive key={part.uuid} object={part} />)}
        </group>
      </group>
    </group>
  );
}

/**
 * Mounts children once the camera comes within `radius` metres of (x, z), and hides them again well
 * outside it. Keeps far models off the network and out of the draw list.
 */
/** `indoors` is the radius for a phone inside the mansion, where a doorway shows little of what stands far outside. */
export function Near({ x, z, radius: open, indoors = open, children }: { x: number; z: number; radius: number; indoors?: number; children: ReactNode }) {
  const [near, setNear] = useState(false);
  const root = useRef<Group>(null);
  const elapsed = useRef(Math.random() * .3);
  const watch = useMemo(() => jumpWatch(15), []);
  useFrame(({ camera }, delta) => {
    if ((elapsed.current += delta) < .3 && !watch.far(camera.position)) return;
    elapsed.current = 0; watch.mark(camera.position);
    const distance = Math.hypot(camera.position.x - x, camera.position.y, camera.position.z - z);
    const radius = indoors !== open && isPhone() && insideHall(camera.position.x, camera.position.z, camera.position.y) ? indoors : open;
    if (!near) { if (distance < radius) setNear(true); return; }
    if (root.current) root.current.visible = distance < radius * (root.current.visible ? 1.2 : 1);
  });
  return near ? <group ref={root}><Suspense fallback={null}>{children}</Suspense></group> : null;
}
