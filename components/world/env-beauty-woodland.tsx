"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { AnimationMixer, Color, Frustum, Matrix4, Sphere, InstancedMesh, Mesh, type MeshStandardMaterial, Object3D, Vector3 } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { bridge } from "./beauty-pond";
import { herd, roaming, wander } from "./beauty-wildlife";
import { contactShade } from "./contact-shadow";
import type { Season } from "./climate";
import { openDraws, take } from "./draw-budget";
import { groundHeight, POND, random, type Place } from "./layout";
import { onMoreBare } from "./more-blocks";
import { inPicture } from "./people-view";
import { playerState } from "./player-state";

import { isPhone } from "./quality";
import { useDispose } from "./use-dispose";

// Wild Trails, CC BY 4.0. Source links and modifications in each GLB's asset.extras.
// 99.Miles, Low Poly Forest Tree Pack. WildMesh 3D, Moose, Deer and Rabbit.
const woods = "/models/world/wild-pine-v1.glb";
const animals = {
  moose: "/models/world/wild-moose-v1.glb",
  deer: "/models/world/wild-deer-v1.glb",
  rabbit: "/models/world/wild-rabbit-v1.glb",
};
export const glade = (x: number) => 216 + Math.sin((x - 15) * .24) * 1.15 - Math.max(0, x - 35) * .13;

/** Distance on the ground from a point to the line between the camera and the visitor. */
export function offSightline(x: number, z: number, cam: { x: number; z: number }, visitor: { x: number; z: number }) {
  const dx = visitor.x - cam.x, dz = visitor.z - cam.z, long = dx * dx + dz * dz;
  // Further away than any following camera: only the camera itself counts.
  const t = long < .01 || long > 400 ? 0 : Math.min(1, Math.max(0, ((x - cam.x) * dx + (z - cam.z) * dz) / long));
  return Math.hypot(x - cam.x - dx * t, z - cam.z - dz * t);
}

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
    const trees = new InstancedMesh(geo, material, 200);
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
    // Layered screens behind the shops, at the avenue and on the west verge.
    for (const [x0, z0, width, depth, count] of [
      [15, 209.6, 49, 2, 34], [15, 220, 31, 2.5, 26],
      [15, 169, 61, 5, 45], [-40, 215, 25, 6, 28],
      [15.5, 201, 2, 10, 9],
    ]) for (let i = 0; i < count; i++) {
      const x = x0 + rand() * width, z = z0 + rand() * depth;
      if (Math.hypot(x, z) > 222 || Math.abs(x - 28) < 1.6) continue;
      const size = (i % 3 ? 2 + rand() * 3 : 5 + rand() * 3) / h;
      transform.position.set(x, -.08, z);
      transform.rotation.y = rand() * 6.28;
      transform.scale.set(size * .82, size, size * .82);
      transform.updateMatrix();
      const color = new Color().setHSL(season === "autumn" ? .1 : .24 + rand() * .12, .4, .52 + rand() * .32);
      if (onMoreBare(x, z, 1)) continue; // the streets behind the shops
      trees.setMatrixAt(n, transform.matrix);
      trees.setColorAt(n++, color);
    }
    trees.count = n;
    trees.frustumCulled = false;
    const box = geo.boundingBox!;
    trees.userData = { height: h, spread: (box.max.x - box.min.x + box.max.z - box.min.z) / 4 };
    return trees;
  }, [scene, season]);
  const batch = useMemo(() => ({
    matrix: grove.instanceMatrix.array.slice(), color: grove.instanceColor!.array.slice(),
    n: grove.count, clip: new Frustum(), vp: new Matrix4(), sphere: new Sphere(), wait: 0, phone: isPhone(),
  }), [grove]);
  useFrame(({ camera }, dt) => {
    if ((batch.wait -= dt) > 0) return;
    batch.wait = .1;
    batch.clip.setFromProjectionMatrix(batch.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let n = 0;
    // Reserve the closest trees first when the phone sees the whole avenue.
    for (const near of [true, false]) for (let i = 0; i < batch.n; i++) {
      const { sphere, matrix, color } = batch;
      sphere.center.fromArray(matrix, 16 * i + 12);
      const distance = camera.position.distanceTo(sphere.center);
      if ((distance < 26) !== near || distance > 95) continue;
      // Branches the camera would look out of, or that stand between it and the visitor, are left out.
      if (distance < 26) {
        const { height, spread } = grove.userData as { height: number; spread: number };
        const wide = Math.hypot(matrix[16 * i], matrix[16 * i + 2]) * spread, top = sphere.center.y + matrix[16 * i + 5] * height;
        if (top > camera.position.y - .4 && offSightline(sphere.center.x, sphere.center.z, camera.position, playerState) < wide) continue;
      }
      sphere.center.y += 4;
      sphere.radius = 6 + distance * .15;
      if (!batch.clip.intersectsSphere(sphere)) continue;
      grove.instanceMatrix.array.set(matrix.subarray(i * 16, i * 16 + 16), n * 16);
      grove.instanceColor!.array.set(color.subarray(i * 3, i * 3 + 3), n * 3);
      n++;
    }
    grove.count = batch.phone ? Math.min(56, n) : n;
    grove.instanceMatrix.needsUpdate = grove.instanceColor!.needsUpdate = true;
  });
  useDispose(() => { grove.geometry.dispose(); grove.material.dispose(); grove.dispose(); }, [grove]);
  return <primitive object={grove} dispose={null} />;
}

function Resident({ kind, start, lane }: { kind: keyof typeof animals; start: number; lane: number }) {
  const { scene, animations } = useGLTF(animals[kind]);
  const large = kind !== "rabbit", moose = kind === "moose";
  const pet = useMemo(() => {
    const body = clone(scene), mixer = new AnimationMixer(body);
    body.position.set(start, .018, glade(start) + lane);
    body.scale.multiplyScalar(moose ? .96 : large ? .89 : 1.2);
    body.rotation.y = -1.2;
    body.traverse(o => { o.frustumCulled = false; });
    const shade = contactShade(), shadow = new Mesh(shade.geometry, shade.material);
    shadow.scale.set(large ? .85 : .34, 1, moose ? 2.55 : large ? 1.86 : .55);
    body.add(shadow);
    const idle = mixer.clipAction(animations[0]).play();
    const walk = mixer.clipAction(animations[1]).play().setEffectiveWeight(0);
    return { body, mixer, idle, walk, life: roaming(kind, body.position), blend: 0 };
  }, [scene, animations, start, lane, large, moose, kind]);
  useEffect(() => {
    herd.add(pet.life);
    return () => { herd.delete(pet.life); };
  }, [pet]);
  useDispose(() => {
    pet.mixer.stopAllAction();
    pet.mixer.uncacheRoot(pet.body);
    pet.body.traverse(o => { if ("isSkinnedMesh" in o) (o as import("three").SkinnedMesh).skeleton.dispose(); });
  }, [pet]);
  const phone = useMemo(isPhone, []);
  useFrame(({ camera, gl }, delta) => {
    const { body, idle, walk, mixer } = pet, p = body.position;
    const dt = Math.min(delta, .08);
    const { yaw, moving, rate } = wander(pet.life, dt, body.rotation.y);
    p.y = groundHeight(p.x, p.z, 0) + .018;
    body.rotation.y = yaw;
    body.visible = camera.position.distanceToSquared(p) < (large ? 2500 : 900) && inPicture(camera, p.x, 0, p.z);
    if (!body.visible) return;
    openDraws(gl.info.render, dt, phone);
    if (!take(moose ? 3 : large ? 4 : 2, moose ? 5286 : large ? 5454 : 2955)) { body.visible = false; return; }
    pet.blend += (Number(moving) - pet.blend) * Math.min(1, dt * 9);
    idle.setEffectiveWeight(1 - pet.blend);
    walk.setEffectiveWeight(pet.blend).setEffectiveTimeScale(rate);
    mixer.update(dt);
  });
  return <primitive object={pet.body} dispose={null} />;
}

export function Woodland({ season }: { season: Season }) {
  // One ordinary travel request leaves walking, camera and subsequent trips free.
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const park = query.get("park");
    if ((park !== "garden" && park !== "woodland" && park !== "koi" && park !== "bridge") || query.has("at") || query.has("fallback")) return;
    const detail: Place = park === "garden"
      ? { id: "garden", label: "West garden", position: [-56.5, -20], yaw: -.29, pitch: -.18, floor: 0 }
      : park === "bridge"
      ? { id: "bridge", label: "Brook crossing", position: [bridge.x+5, bridge.z], yaw: Math.PI/2, pitch: -.18, floor: 0 }
      : park === "koi"
      ? { id: "koi", label: "Koi pond", position: [POND.x, POND.z + POND.radius + .7], yaw: 0, pitch: -.38, floor: 0 }
      : { id: "woodland", label: "Woodland park", position: [15, glade(15)], yaw: -1.63, pitch: -.12, floor: 0 };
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
      <Resident kind="moose" start={34} lane={1.6} />
      <Resident kind="deer" start={26} lane={0} />
      <Resident kind="rabbit" start={18} lane={1.3} />
      <Resident kind="rabbit" start={22} lane={-.8} />
    </Suspense>
  </> : null;
}
