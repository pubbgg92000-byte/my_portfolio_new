"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BufferGeometry, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, Object3D, ShaderMaterial } from "three";
import { PondCrossing } from "./env-beauty-pond";
import { PondLight } from "./env-beauty-pond-light";
import { envUniforms } from "./env-state";
import { pondIce } from "./env-water";
import { POND, random } from "./layout";
import { playerState } from "./player-state";
import { isPhone } from "./quality";
import { createCone } from "./view-cone";
import { useDispose } from "./use-dispose";

// Elliptical cross sections taper from the nose to the caudal peduncle.
// The fins share the body's flex, including the split lobes of the tail.
function carp() {
  const xyz: number[] = [], indices: number[] = [];
  const sections = [[.43,.012,.015],[.35,.076,.068],[.19,.112,.11],[-.04,.094,.108],[-.26,.045,.066],[-.36,.018,.035]];
  for (const [x,w,h] of sections) for (let j = 0; j < 8; j++) {
    const a = j * Math.PI / 4, i = xyz.length / 3, next = j === 7 ? i - 7 : i + 1;
    xyz.push(x, h * Math.cos(a), w * Math.sin(a));
    if (i >= 8) indices.push(i-8,i,next, next,next-8,i-8);
  }
  for (let i = 1; i < 7; i++) indices.push(0,i,i+1,40,41+i,40+i);
  function fin(...points: number[]) {
    const i = xyz.length / 3;
    xyz.push(...points);
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  for (const s of [-1,1]) {
    fin(-.34,0,0, -.35,s*.033,0, -.585,s*.132,0, -.51,0,0);
    fin(.19,0,.085*s, .09,-.045,.195*s, -.015,-.05,.187*s, .045,-.02,.075*s);
    fin(-.08,-.03,.07*s, -.14,-.065,.133*s, -.23,-.05,.122*s, -.17,-.02,.05*s);
  }
  fin(.13,.09,0, .04,.143,0, -.18,.106,0, -.24,.046,0);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(xyz,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function shoal() {
  const rand = random(812), count = isPhone() ? 28 : 52;
  const fish = Array.from({ length: count }, (_, i) => {
    const school = Math.floor(i / 4);
    return {
      angle: 1.14 + school * 2.4 + (i % 4) * .105 + rand() * .05,
      radius: (school % 3 === 0 ? 14.5 : 4 + (school * 7 % 9)) + (i % 2) * .86 + rand() * .5,
      speed: (.52 + rand() * .16) * (school % 2 ? -1 : 1),
      size: .62 + rand() * .51, phase: rand() * 6.28, dive: 0,
    };
  });
  const material = new ShaderMaterial({
    side: DoubleSide,
    uniforms: { time: envUniforms.uTime, night: envUniforms.uNight },
    vertexShader: `
      attribute float phase;
      uniform float time;
      varying vec3 local;
      varying float seed, light, depth;
      void main(){
        seed = phase;
        local = position;
        vec3 p = position;
        float flex = smoothstep(0.,.6,.18-p.x);
        p.z += sin(time*6. + phase + 6.*p.x) * (.012 + flex*.147);
        p.y += .012 * sin(time*4. + phase + p.x*4.);
        vec4 world = modelMatrix * instanceMatrix * vec4(p,1.);
        light = .78 + normal.y*.27 + .16*sin(world.x*16.+world.z*10.+time*2.);
        depth = .08-world.y;
        // Subtle distortion and apparent depth compression under water.
        world.xz += .012*sin(world.zx*12.+time*2.);
        world.y += depth*.12;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec3 local;
      varying float seed, light, depth;
      uniform float night;
      void main(){
        float x = local.x, y = abs(local.z);
        float pattern = sin(21.*x+seed)+cos(34.*y+seed)+sin(31.*(x+y));
        vec3 base = mix(vec3(1.,.93,.8),vec3(1.,.095,.008),smoothstep(-.5,.2,pattern));
        if (fract(seed) < .33) base = mix(vec3(1.,.65,.04),vec3(.95,.21,.02),smoothstep(.0,1.,pattern));
        if (fract(seed) > .65) base = mix(base,vec3(.022,.052,.087),smoothstep(.6,1.,-pattern));
        if (x < -.36 || y > .112) base = mix(base,vec3(1.,.68,.31),.6);
        if (length(vec2(x-.336,local.y-.024)) < .016 && y > .048) base = vec3(.006);
        vec3 c = mix(base*light,vec3(.028,.26,.3),smoothstep(.06,.54,depth)*.6);
        gl_FragColor = vec4(c*(1.-night*.72),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new InstancedMesh(carp(), material, count);
  mesh.geometry.setAttribute("phase", new InstancedBufferAttribute(Float32Array.from(fish, f => f.phase), 1));
  mesh.position.set(POND.x, 0, POND.z);
  mesh.frustumCulled = false;
  return { fish, mesh, cone: createCone(), transform: new Object3D() };
}

export function Koi() {
  const school = useMemo(shoal, []);
  const clock = useRef(0);
  useDispose(() => {
    school.mesh.geometry.dispose(); school.mesh.material.dispose(); school.mesh.dispose();
  }, [school]);
  useFrame(({ camera }, delta) => {
    const { mesh, transform, fish, cone } = school;
    mesh.visible = pondIce.value < .4 && camera.position.distanceToSquared(mesh.position) < 42 ** 2;
    if (!mesh.visible) return;
    const dt = Math.min(.08, delta), t = clock.current += dt;
    cone.aim(camera);
    let visible = 0;
    fish.forEach(f => {
      const a = f.angle, c = Math.cos(a), s = Math.sin(a);
      const r = f.radius + Math.sin(t * .28 + f.phase) * .68 - f.dive;
      const x = r * c, z = r * s;
      const startled = !playerState.fly && Math.hypot(POND.x + x - playerState.x, POND.z + z - playerState.z) < 4.8;
      const diveRate = ((startled ? 1.7 : 0) - f.dive) * (startled ? 1.4 : .45);
      f.dive += diveRate * dt;
      const radial = .68 * .28 * Math.cos(t * .28 + f.phase) - diveRate;
      const tangent = f.speed * (1 + f.dive + .23 * Math.sin(f.phase + t));
      f.angle += dt * tangent / r;
      if (!cone.sees(POND.x + x, POND.z + z, 1, 2)) return;
      const depth = .023 + f.size * .157 + (.5 + .5*Math.sin(.72*t+f.phase)) * (.33-.275*f.size) + .019*f.dive;
      transform.position.set(x, .08-depth, z);
      transform.rotation.set(0, -a - Math.atan2(tangent, radial), -.075*Math.cos(t*.72+f.phase), "YXZ");
      transform.scale.setScalar(f.size);
      transform.updateMatrix();
      mesh.setMatrixAt(visible, transform.matrix);
      mesh.geometry.attributes.phase.array[visible++] = f.phase;
    });
    mesh.count = visible;
    mesh.geometry.attributes.phase.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <><primitive object={school.mesh} dispose={null} /><PondLight /><PondCrossing /></>;
}
