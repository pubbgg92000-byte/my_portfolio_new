"use client";

import { useAnimations, useGLTF } from "@react-three/drei";
import { type ThreeElements, useFrame } from "@react-three/fiber";
import { type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { AnimationMixer, Box3, BufferAttribute, BufferGeometry, Color, Group, Matrix4, Mesh, type MeshStandardMaterial, type Object3D, Vector3 } from "three";
import { createStride, updateStride } from "./stride";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";

const WORLD = "/models/world";
export const MODEL_URLS = {
  robot: "/models/studio/robot.glb",
  sedan: "/models/studio/sedan.glb",
  museum: `${WORLD}/museum.glb`,
  island: `${WORLD}/island-v2.glb`,
  "city-block": `${WORLD}/city-block.glb`,
  "simple-building": `${WORLD}/simple-building.glb`,
  "store-building": `${WORLD}/store-building-v2.glb`,
  "tower-building": `${WORLD}/tower-building.glb`,
  office: `${WORLD}/office.glb`,
  mountain: `${WORLD}/mountain.glb`,
  tree: `${WORLD}/tree.glb`,
  turbine: `${WORLD}/turbine.glb`,
  plane: `${WORLD}/plane.glb`,
  helicopter: `${WORLD}/helicopter-v2.glb`,
  train: `${WORLD}/train.glb`,
  supercar: `${WORLD}/supercar.glb`,
  bird: `${WORLD}/bird.glb`,
  hummingbird: `${WORLD}/hummingbird.glb`,
  "flying-bird": `${WORLD}/flying-bird-v2.glb`,
  "bird-monster": `${WORLD}/bird-monster.glb`,
  rhino: `${WORLD}/rhino-v2.glb`,
  "food-stand": `${WORLD}/food-stand.glb`,
  staircase: `${WORLD}/staircase.glb`,
  sweeper: `${WORLD}/sweeper.glb`,
  "biped-robot": `${WORLD}/biped-robot.glb`,
  "loft-16": `${WORLD}/loft-16.glb`,
  "loft-15": `${WORLD}/loft-15.glb`,
  "loft-18": `${WORLD}/loft-18.glb`,
  "interior-14": `${WORLD}/interior-14.glb`,
  "art-poplars": `${WORLD}/art-poplars-v2.glb`,
  "kylo-ren": `${WORLD}/kylo-ren.glb`,
  "poe-dameron": `${WORLD}/poe-dameron.glb`,
  "jyn-erso": `${WORLD}/jyn-erso.glb`,
  "cassian-andor": `${WORLD}/cassian-andor.glb`,
  "mace-windu": `${WORLD}/mace-windu.glb`,
  spartan: `${WORLD}/spartan.glb`,
  "fountain-sim": `${WORLD}/fountain-sim.glb`,
  "sports-car": `${WORLD}/sports-car.glb`,
  "retro-car": `${WORLD}/retro-car.glb`,
  "dirty-car": `${WORLD}/dirty-car.glb`,
} as const;

export type ModelName = keyof typeof MODEL_URLS;

/**
 * Per-model clean-up for downloads that ship extra scenery.
 * drop: material or node names to remove before measuring (e.g. a baked sky dome).
 * groundY: source-space height that should sit at the model's origin instead of its lowest point.
 * box: known source-space size/centre, for rigs whose measured bounds are unreliable.
 */
const MODEL_FIXES: Partial<Record<ModelName, { drop?: RegExp; groundY?: number; box?: { size: [number, number, number]; centre: [number, number, number] } }>> = {
  island: { drop: /skybox/i, groundY: 0.2, box: { size: [61, 11, 61], centre: [0, 0, 0] } },
  museum: { drop: /^material$/, groundY: 0 },
  "fountain-sim": { drop: /^hShape$/ },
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
  /** Add a lightweight stride to the downloaded Mixamo idle pose. */
  gait?: { speed: number; phase: number };
};

/** Loads a model, sits it on y=0, centres it and scales it to real-world metres. */
export function Model({ name, height, length, animation, timeScale = 1, shadows = false, tint, gait, ...group }: ModelProps) {
  const { scene, animations } = useGLTF(MODEL_URLS[name]);
  const walking = Boolean(gait);
  const root = useRef<Group>(null);
  const { object, scale, offset } = useMemo(() => {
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
    if (!walking && (animation === false || !animations.length)) copy = mergeStatic(name, copy);
    if (walking && animations[0]) {
      const pose = new AnimationMixer(copy);
      pose.clipAction(animations[0]).play();
      pose.update(0);
      // Keep the sampled idle pose, without letting the source root-motion track
      // translate the pedestrian a second time while its path moves it.
    }
    copy.traverse((child: Object3D) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = shadows;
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
    return { object: copy, scale: factor, offset: [-centre.x, -(fix?.groundY ?? minY), -centre.z] as const };
  }, [scene, animations, animation, name, height, length, shadows, tint, walking]);

  const { actions, names } = useAnimations(animations, root);
  useEffect(() => {
    if (walking || animation === false || !names.length) return;
    const action = actions[animation ?? names[0]];
    action?.reset().play().setEffectiveTimeScale(timeScale);
    return () => { action?.stop(); };
  }, [actions, names, animation, timeScale, walking]);

  const stride = useMemo(() => createStride(object), [object]);
  useFrame(({ clock }) => {
    if (gait && root.current) updateStride(stride, object, root.current, offset[1], clock.elapsedTime * gait.speed * 5.6 + gait.phase);
  });

  return (
    <group {...group}>
      <group scale={scale} rotation-y={gait ? stride.heading : 0}>
        <group ref={root} position={offset}>
          <primitive object={object} />
        </group>
      </group>
    </group>
  );
}

/**
 * Mounts children once the camera comes within `radius` metres of (x, z), and hides them again well
 * outside it. Keeps far models off the network and out of the draw list.
 */
export function Near({ x, z, radius, children }: { x: number; z: number; radius: number; children: ReactNode }) {
  const [near, setNear] = useState(false);
  const root = useRef<Group>(null);
  const elapsed = useRef(Math.random() * .3);
  useFrame(({ camera }, delta) => {
    if ((elapsed.current += delta) < .3) return;
    elapsed.current = 0;
    const distance = Math.hypot(camera.position.x - x, camera.position.z - z);
    if (!near) { if (distance < radius) setNear(true); return; }
    if (root.current) root.current.visible = distance < radius * (root.current.visible ? 1.2 : 1);
  });
  return near ? <group ref={root}><Suspense fallback={null}>{children}</Suspense></group> : null;
}
