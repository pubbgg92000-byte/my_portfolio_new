"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { DoubleSide, DynamicDrawUsage, Euler, Frustum, InstancedBufferAttribute, type InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Sphere, Vector3, Vector4 } from "three";
import { fresh } from "./dice";
import { birdBody } from "./bird-shape";
import { openDraws, take } from "./draw-budget";
import { driveState } from "./drive-state";
import { envState, envUniforms } from "./env-state";
import { BIRDS_EVENT, Flock, type FlockPlan, plans, type Threat } from "./flock";
import { crowdNow } from "./hero-actions";
import { insideHall } from "./layout";
import { CrowdShades } from "./people";
import { playerState } from "./player-state";
import { isPhone } from "./quality";
import { useDispose } from "./use-dispose";

/** Metres from the camera beyond which a flock neither moves nor is drawn. A starling at the end of that is two pixels. */
const REACH = { pigeon: 85, gull: 120, starling: 100 };
/** After dark they stay where they are. */
const NIGHT = .55;

/** Beats, folds and tucks one bird in the vertex shader, from four numbers and the legs. */
function birdMaterial(joints: [number, number, number, number]) {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: .72, metalness: 0, side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uJoints = { value: new Vector4(...joints) }; shader.uniforms.uNight = envUniforms.uNight;
    // The sky shines through thin wings and lights a bird from below as well: without it they are black marks against the day.
    shader.fragmentShader = "uniform float uNight;\n" + shader.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * .34 * (1. - uNight);");
    shader.vertexShader = `
      attribute vec3 part; attribute vec3 folded; attribute vec4 pose; attribute float legs;
      uniform vec4 uJoints; // height of the hips, lean when standing, wrist, half width
      vec3 birdTurn(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z); }
    ` + shader.vertexShader
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
      float birdSide = sign(part.x), birdOut = abs(part.x);
      bool birdWing = birdOut > 0.;
      // The whole body leans back to stand and tips forward to reach the ground.
      float birdLean = pose.z * -uJoints.y + pose.w * (uJoints.y + .55);
      if (birdWing) {
        float a = birdOut > uJoints.z ? pose.y : pose.x;
        objectNormal = normalize(mix(vec3(-birdSide * sin(a), cos(a), 0.), vec3(birdSide, .35, 0.), pose.z));
      }
      if (part.z < .5) objectNormal = birdTurn(objectNormal, birdLean);`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
      if (birdWing) {
        float inner = min(birdOut, uJoints.z), outer = max(birdOut - uJoints.z, 0.);
        vec3 spread = transformed + vec3(birdSide * (cos(pose.x) * inner + cos(pose.y) * outer), sin(pose.x) * inner + sin(pose.y) * outer, 0.);
        transformed = mix(spread, folded, pose.z);
      }
      if (part.z > .5) transformed = mix(vec3(position.x, uJoints.x, -.03 + position.z * .3), transformed, legs);
      else {
        vec3 hips = vec3(0., uJoints.x, 0.);
        transformed = hips + birdTurn(transformed - hips, birdLean);
        // The neck stretches for the last bit.
        transformed += part.y * pose.w * vec3(0., -uJoints.x * .32, uJoints.w * .5);
      }`);
  };
  material.customProgramCacheKey = () => "bird";
  return material;
}

const matrix = new Matrix4(), turn = new Quaternion(), euler = new Euler(0, 0, 0, "YXZ"), at = new Vector3(), one = new Vector3(1, 1, 1);
const frustum = new Frustum(), product = new Matrix4(), ball = new Sphere(undefined, .8);

/** Who the birds keep away from, filled once a frame for all the flocks. */
const threats: Threat[] = [];
let threatFrame = -1;
function gather(frame: number, shy: number) {
  if (frame !== threatFrame) {
    threatFrame = frame; threats.length = 0;
    threats.push({ x: 0, z: 0, reach: 0 });
    if (driveState.moving) threats.push({ x: driveState.x, z: driveState.z, reach: 7 });
    // Somebody passing by only moves the birds at their feet.
    for (const p of crowdNow.people) if ((p.floor ?? 0) < .8) threats.push({ x: p.x, z: p.z, reach: .7 });
  }
  const { x, z, fly, speed } = playerState, me = threats[0], out = !fly && !driveState.active && !insideHall(x, z, playerState.y);
  me.x = x; me.z = z; me.reach = out ? shy * (Math.abs(speed) > 3 ? 2 : Math.abs(speed) > .2 ? 1 : .55) : 0;
  return threats;
}

function FlockView({ plan }: { plan: FlockPlan }) {
  const mesh = useRef<InstancedMesh>(null);
  const flock = useMemo(() => new Flock(plan, envState.night > NIGHT, fresh(7)), [plan]);
  const rig = useMemo(() => {
    const body = birdBody(plan.kind), n = plan.count;
    const pose = new InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(DynamicDrawUsage), legs = new InstancedBufferAttribute(new Float32Array(n), 1).setUsage(DynamicDrawUsage);
    body.geometry.setAttribute("pose", pose); body.geometry.setAttribute("legs", legs);
    return { ...body, pose, legs, material: birdMaterial(body.joints) };
  }, [plan]);
  useDispose(() => { rig.geometry.dispose(); rig.material.dispose(); }, [rig]);
  // A small shade under each that stands near the camera.
  const shades = useMemo(() => plan.perch ? [] : flock.birds.map(() => ({ x: 0, z: 0, floor: 0, gone: true, size: .3 })), [flock, plan]);
  const heard = useRef(0);
  useEffect(() => { const m = mesh.current; m?.instanceMatrix.setUsage(DynamicDrawUsage); return () => { m?.dispose(); }; }, []);
  useFrame(({ camera, gl }, delta) => {
    const m = mesh.current;
    if (!m) return;
    const dx = camera.position.x - plan.home.x, dz = camera.position.z - plan.home.z, reach = REACH[plan.kind];
    m.visible = false;
    if (dx * dx + dz * dz > reach * reach) { for (const s of shades) s.gone = true; return; }
    openDraws(gl.info.render, delta, isPhone());
    flock.tick(Math.min(delta, .12), gather(gl.info.render.frame, plan.shy), envState.night > NIGHT);
    if (flock.bursts !== heard.current) {
      heard.current = flock.bursts;
      window.dispatchEvent(new CustomEvent(BIRDS_EVENT, { detail: { ...flock.burst, kind: plan.kind } }));
    }
    frustum.setFromProjectionMatrix(product.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const pose = rig.pose.array as Float32Array, legs = rig.legs.array as Float32Array, gull = plan.kind === "gull";
    let n = 0;
    flock.birds.forEach((b, i) => {
      at.set(b.x, b.y, b.z);
      const shade = shades[i];
      if (shade) { shade.x = b.x; shade.z = b.z; shade.floor = b.y - .02; shade.gone = b.mode !== "down" || at.distanceToSquared(camera.position) > 26 * 26; }
      ball.center.copy(at);
      if (b.hidden || !frustum.intersectsSphere(ball)) return;
      m.setMatrixAt(n, matrix.compose(at, turn.setFromEuler(euler.set(-b.pitch, b.heading, b.bank)), one));
      // The hand of the wing follows the arm a little later, and a gull holds it lower.
      const rise = gull ? .2 : .1 + .22 * (1 - b.beat), arm = rise + b.beat * .78 * Math.sin(b.stroke), k = n * 4;
      pose[k] = arm; pose[k + 1] = arm * .45 + (gull ? -.16 : 0) + b.beat * .85 * Math.sin(b.stroke - .85); pose[k + 2] = b.fold; pose[k + 3] = b.peck;
      legs[n++] = b.legs;
    });
    if (!n || !take(1, n * rig.triangles)) return;
    m.visible = true; m.count = n;
    m.instanceMatrix.needsUpdate = rig.pose.needsUpdate = rig.legs.needsUpdate = true;
  });
  return <>
    <instancedMesh ref={mesh} name={`birds ${plan.kind}`} args={[rig.geometry, rig.material, plan.count]} frustumCulled={false} visible={false} dispose={null} />
    {shades.length ? <CrowdShades agents={shades} /> : null}
  </>;
}

/** All the flocks of the island: one draw call for each that is in the picture. */
export function Birds() {
  const list = useMemo(() => plans(isPhone()), []);
  return <>{list.map((plan) => <FlockView key={plan.kind} plan={plan} />)}</>;
}
