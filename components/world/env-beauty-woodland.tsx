"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { AnimationMixer, Color, InstancedMesh, Mesh, type MeshStandardMaterial, Object3D, Vector3 } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { contactShade } from "./contact-shadow";
import type { Season } from "./climate";
import { openDraws, take } from "./draw-budget";
import { random } from "./layout";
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
    return { body, mixer, idle, walk, wait: start % 5, goal: start, blend: 0, shy: false };
  }, [scene, animations, start, lane, deer]);
  useEffect(() => () => { pet.mixer.stopAllAction(); pet.mixer.uncacheRoot(pet.body); }, [pet]);
  const phone = useMemo(isPhone, []);
  useFrame(({ camera, gl }, delta) => {
    const { body, idle, walk, mixer } = pet, p = body.position;
    const dt = Math.min(delta, .08), v = playerState;
    const shy = !v.fly && Math.hypot(v.x - p.x, v.z - p.z) < (deer ? 4 : 2.6);
    if (shy && !pet.shy) {
      pet.goal = Math.min(44, Math.max(16, p.x + (p.x > v.x ? 6 : -6)));
      pet.wait = 0;
    }
    pet.shy = shy;
    if (Math.abs(pet.goal - p.x) < .04 && (pet.wait -= dt) <= 0) {
      pet.goal = 16 + Math.random() * 28;
      pet.wait = 2 + Math.random() * 7;
    }
    const dx = pet.goal - p.x, dir = Math.sign(dx);
    const heading = Math.atan2(dir, glade(p.x + dir) - glade(p.x));
    const turn = Math.atan2(Math.sin(heading - body.rotation.y), Math.cos(heading - body.rotation.y));
    const moving = Math.abs(dx) > .03;
    if (moving) body.rotation.y += Math.max(-3 * dt, Math.min(3 * dt, turn));
    const speed = (deer ? 1.25 : .62) * (shy ? 1.45 : 1);
    if (moving && Math.abs(turn) < .6) {
      p.x += dir * Math.min(Math.abs(dx), dt * speed);
      p.z = glade(p.x) + lane;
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
