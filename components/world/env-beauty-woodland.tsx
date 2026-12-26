"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { AnimationMixer, Color, InstancedMesh, Mesh, type MeshStandardMaterial, Object3D, Vector3 } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { contactShade } from "./contact-shadow";
import type { Season } from "./climate";
import { openDraws, take } from "./draw-budget";
import { random, type Place } from "./layout";
import { inPicture } from "./people-view";
import { playerState } from "./player-state";
import { isPhone } from "./quality";
import { useDispose } from "./use-dispose";

// Wild Trails, CC BY 4.0. Source links and modifications in each GLB's asset.extras.
// 99.Miles, Low Poly Forest Tree Pack. WildMesh 3D, Deer and Rabbit.
const woods = "/models/world/wild-pine-v1.glb";
const animals = {
  deer: "/models/world/wild-deer-v1.glb",
  rabbit: "/models/world/wild-rabbit-v1.glb",
};
export const glade = (x: number) => 216 + Math.sin((x - 15) * .24) * 1.15 - Math.max(0, x - 35) * .13;

// Only the soft branch fans, rooted to the ground like spreading mountain pine.
// No solid trunks on the baked walking surface.
function Pines({ season }: { season: Season }) {
  const { scene } = useGLTF(woods);
  const grove = useMemo(() => {
    scene.updateMatrixWorld(true);
    const source = scene.getObjectByProperty("isMesh", true) as Mesh;
    const geo = source.geometry.clone().applyMatrix4(source.matrixWorld);
    geo.center(); geo.computeBoundingBox();
    const h = geo.boundingBox!.getSize(new Vector3()).y;
    geo.translate(0, h / 2, 0);
    const rand = random(491), transform = new Object3D();
    const material = (source.material as MeshStandardMaterial).clone();
    material.color.setRGB(.78, 1.65, 1.12);
    material.emissiveMap = material.map;
    material.emissive.setRGB(.08, .23, .15);
    const trees = new InstancedMesh(geo, material, 54);
    let n = 0;
    for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
      const x = 16 + i * 3.9 + rand();
      if (side < 0 && x > 41 || side > 0 && i === 3) continue;
      for (let j = 0; j < 3; j++) {
        const u = x + (rand() - .5) * 3;
        const z = glade(u) + side * (j ? 3.6 + rand() : 4.9);
        if (z < 210 || Math.hypot(u, z) > 223) continue;
        const size = (j ? 1.3 + rand() * 2.4 : 4 + rand() * 3) / h;
        transform.position.set(u, -.06, z);
        transform.rotation.y = rand() * Math.PI * 2;
        transform.scale.set(size, size * (1 + rand() * .23), size);
        transform.updateMatrix();
        trees.setMatrixAt(n, transform.matrix);
        trees.setColorAt(n++, new Color().setHSL((season === "autumn" ? .08 : season === "winter" ? .4 : .26) + rand() * .08, .48, .57 + rand() * .24));
      }
    }
    trees.count = n;
    return trees;
  }, [scene, season]);
  useDispose(() => { grove.geometry.dispose(); grove.material.dispose(); grove.dispose(); }, [grove]);
  return <primitive object={grove} dispose={null} />;
}

// A convex clearing inside the tree line, clear of the road and the two oak trunks.
const herd = new Set<Vector3>();
function destination(p: Vector3, goal: Vector3, flee: boolean) {
  let best = -Infinity;
  for (let i = 0; i < 12; i++) {
    const x = p.x + (Math.random() - .5) * 16;
    const z = p.z + (Math.random() - .5) * 7;
    if (x < 15 || x > 43 || z < 213.7 || z > 218.5 || Math.hypot(x, z) > 222.8) continue;
    const distance = Math.hypot(x - p.x, z - p.z);
    if (distance < 1.2) continue;
    let score = flee ? Math.hypot(x - playerState.x, z - playerState.z) : Math.random() * 4;
    for (const other of herd) if (other !== p && Math.hypot(x - other.x, z - other.z) < 2) score -= 5;
    if (score > best) { best = score; goal.set(x, p.y, z); }
  }
}

function Resident({ kind, start, lane }: { kind: keyof typeof animals; start: number; lane: number }) {
  const { scene, animations } = useGLTF(animals[kind]);
  const deer = kind === "deer";
  const pet = useMemo(() => {
    const body = clone(scene), mixer = new AnimationMixer(body);
    body.position.set(start, .018, glade(start) + lane);
    body.scale.multiplyScalar(deer ? .89 : 1.2);
    body.rotation.y = -1.2;
    body.traverse(o => { o.frustumCulled = false; });
    const shade = contactShade(), shadow = new Mesh(shade.geometry, shade.material);
    shadow.scale.set(deer ? .85 : .34, 1, deer ? 1.86 : .55);
    body.add(shadow);
    const idle = mixer.clipAction(animations[0]).play();
    const walk = mixer.clipAction(animations[1]).play().setEffectiveWeight(0);
    return { body, mixer, idle, walk, wait: start % 3, goal: body.position.clone(), blend: 0, shy: false, crowded: false };
  }, [scene, animations, start, lane, deer]);
  useEffect(() => {
    herd.add(pet.body.position);
    return () => { herd.delete(pet.body.position); };
  }, [pet]);
  useDispose(() => {
    pet.mixer.stopAllAction();
    pet.mixer.uncacheRoot(pet.body);
    pet.body.traverse(o => { if ("isSkinnedMesh" in o) (o as import("three").SkinnedMesh).skeleton.dispose(); });
  }, [pet]);
  const phone = useMemo(isPhone, []);
  useFrame(({ camera, gl }, delta) => {
    const { body, idle, walk, mixer } = pet, p = body.position;
    const dt = Math.min(delta, .08), v = playerState;
    const shy = !v.fly && Math.hypot(v.x - p.x, v.z - p.z) < (deer ? 4 : 2.6);
    let close = false;
    for (const other of herd) if (other !== p && other.distanceToSquared(p) < 1) close = true;
    if ((shy && !pet.shy) || (close && !pet.crowded) ||
        (p.distanceToSquared(pet.goal) < .001 && (pet.wait -= dt) <= 0)) {
      destination(p, pet.goal, shy);
      pet.wait = shy ? .4 : .7 + Math.random() * (deer ? 4 : 2.5);
    }
    pet.shy = shy;
    pet.crowded = close;
    const heading = Math.atan2(pet.goal.x - p.x, pet.goal.z - p.z);
    const turn = Math.atan2(Math.sin(heading - body.rotation.y), Math.cos(heading - body.rotation.y));
    const moving = p.distanceToSquared(pet.goal) >= .001;
    if (moving) body.rotation.y += Math.max(-3 * dt, Math.min(3 * dt, turn));
    const speed = (deer ? 1.25 : .62) * (shy ? 1.45 : 1);
    if (moving && Math.abs(turn) < .6) {
      p.lerp(pet.goal, Math.min(1, dt * speed / p.distanceTo(pet.goal)));
    }
    body.visible = camera.position.distanceToSquared(p) < (deer ? 2500 : 900) && inPicture(camera, p.x, 0, p.z);
    if (!body.visible) return;
    openDraws(gl.info.render, dt, phone);
    if (!take(deer ? 4 : 2, deer ? 5454 : 2955)) { body.visible = false; return; }
    pet.blend += (Number(moving) - pet.blend) * Math.min(1, dt * 9);
    idle.setEffectiveWeight(1 - pet.blend);
    walk.setEffectiveWeight(pet.blend).setEffectiveTimeScale(shy ? 1.45 : 1);
    mixer.update(dt);
  });
  return <primitive object={pet.body} dispose={null} />;
}

export function Woodland({ season }: { season: Season }) {
  // One ordinary travel request leaves walking, camera and subsequent trips free.
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    if (query.get("park") !== "woodland" || query.has("at") || query.has("fallback")) return;
    const detail: Place = { id: "woodland", label: "Woodland park", position: [15, glade(15)], yaw: -1.63, pitch: -.12, floor: 0 };
    const frame = requestAnimationFrame(() => window.dispatchEvent(new CustomEvent("world:go", { detail })));
    return () => cancelAnimationFrame(frame);
  }, []);
  const [near, setNear] = useState(false);
  const check = useRef(0);
  useFrame(({ camera }, dt) => {
    if ((check.current -= dt) > 0) return;
    check.current = .32;
    const { x, z } = camera.position;
    const inside = Math.hypot(x - 31, z - 216) < (near ? 92 : 78);
    if (near !== inside) setNear(inside);
  });
  return near ? <>
    <Suspense fallback={null}><Pines season={season} /></Suspense>
    <Suspense fallback={null}>
      <Resident kind="deer" start={26} lane={0} />
      <Resident kind="rabbit" start={18} lane={1.3} />
      <Resident kind="rabbit" start={32} lane={-1.3} />
    </Suspense>
  </> : null;
}
