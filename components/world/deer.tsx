"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { AnimationMixer, type Mesh } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { createHerd, DEER_SHY, type DeerClip, inPark, startsIn, stepHerd } from "./deer-herd";
import { fresh } from "./dice";
import { groundHeight, POND } from "./layout";
import { MODEL_URLS } from "./model";
import { mulberry32 } from "./people-crowd";
import { bend, DeerLife, RIGHT, sightOf, UP } from "./pet-life";
import { playerState } from "./player-state";
import { isPhone } from "./quality";

/** Ground speed of each baked walk cycle in metres per second: played at v / natural, the hooves do not slide. */
const NATURAL = { stag: .708, doe: .6 } as const;
const HERD: { kind: keyof typeof NATURAL; size: number }[] = [{ kind: "stag", size: 1 }, { kind: "doe", size: 1 }, { kind: "doe", size: .9 }];
const RESTS: DeerClip[] = ["Idle", "Graze", "Look"];

/** A stag and two does that roam the park round the pond, each on a way of its own, stop to graze, and look up when a visitor comes close. */
export function DeerHerd() {
  const stag = useGLTF(MODEL_URLS.stag), doe = useGLTF(MODEL_URLS.doe);
  const herd = useMemo(() => {
    const random = mulberry32(fresh(19));
    return createHerd(startsIn(inPark, [POND.x, POND.z], 30, HERD.length, random), inPark, fresh(7));
  }, []);
  const bodies = useMemo(() => HERD.map(({ kind, size }, i) => {
    const source = kind === "stag" ? stag : doe, object = clone(source.scene), mixer = new AnimationMixer(object);
    object.scale.multiplyScalar(size);
    object.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      // The skinned pose reaches past the bind pose, and the herd is hidden as a whole when far away.
      mesh.frustumCulled = false; mesh.castShadow = !isPhone(); mesh.receiveShadow = true;
    });
    const action = (name: string) => {
      const a = mixer.clipAction(source.animations.find((clip) => clip.name === name)!);
      a.setEffectiveWeight(0); a.time = i * 1.7;
      return a;
    };
    const bones = ["Head_L001", "Head_R001", "Backbone002", "Head"].map((name) => object.getObjectByName(name));
    return { object, mixer, bones, life: new DeerLife(fresh(31 + i)), walk: action("Walk"), rests: RESTS.map(action), weights: [1, 0, 0], natural: NATURAL[kind] * size };
  }), [stag, doe]);
  // Started here, not above, so React's development remount starts the clips again.
  useEffect(() => {
    bodies.forEach((b) => [b.walk, ...b.rests].forEach((a) => a.play()));
    return () => bodies.forEach((b) => { b.mixer.stopAllAction(); });
  }, [bodies]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, .1);
    stepHerd(herd, dt, (i) => Math.hypot(bodies[i].object.position.x - playerState.x, bodies[i].object.position.z - playerState.z));
    herd.deer.forEach((d, i) => {
      const b = bodies[i], p = b.object.position;
      p.set(d.x, groundHeight(d.x, d.z, 0), d.z);
      b.object.rotation.y = d.heading;
      const walk = Math.min(1, d.v / .4), k = 1 - Math.exp(-3 * dt);
      b.walk.setEffectiveWeight(walk).setEffectiveTimeScale(d.v / b.natural);
      b.rests.forEach((a, r) => { b.weights[r] += ((RESTS[r] === d.rest ? 1 : 0) - b.weights[r]) * k; a.setEffectiveWeight(b.weights[r] * (1 - walk)); });
      b.mixer.update(dt);
      const [left, right, neck, head] = b.bones, { life } = b;
      life.step(dt, d.rest === "Graze" && walk < .5, playerState.fly ? null : sightOf(p.x, p.z, b.object.rotation.y, playerState.x, playerState.z), DEER_SHY);
      bend(neck, b.object, UP, life.look * .5); bend(head, b.object, UP, life.look * .5);
      bend(left, b.object, RIGHT, life.ears[0]); bend(right, b.object, RIGHT, life.ears[1]);
    });
  });
  return <group name="deer">{bodies.map((b, i) => <primitive key={i} object={b.object} />)}</group>;
}
