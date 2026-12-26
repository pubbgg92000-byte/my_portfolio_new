"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { InstancedBufferAttribute, InstancedMesh, Object3D, PlaneGeometry, ShaderMaterial } from "three";
import { envUniforms } from "./env-state";
import { pondIce } from "./env-water";
import { POND, random } from "./layout";
import { playerState } from "./player-state";
import { isPhone } from "./quality";
import { useDispose } from "./use-dispose";

// The pond surface is opaque. Composite shallow-water silhouettes just under
// the lily pads, letting the existing reflected sky show through the scales.
function shoal() {
  const rand = random(812), count = isPhone() ? 36 : 56;
  const fish = Array.from({ length: count }, (_, i) => {
    const school = Math.floor(i / 4);
    return {
      angle: 1.14 + school * 2.4 + (i % 4) * .105 + rand() * .05,
      radius: (school % 3 === 0 ? 14.2 : 4 + (school * 7 % 9)) + (i % 2) * .86 + rand() * .5,
      speed: (.52 + rand() * .16) * (school % 2 ? -1 : 1),
      size: .72 + rand() * .72, phase: rand() * 6.28, dive: 0,
    };
  });
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: envUniforms.uTime, night: envUniforms.uNight, ice: pondIce },
    vertexShader: `
      attribute float phase;
      varying vec2 p;
      varying float seed;
      void main(){
        p = position.xy;
        seed = phase;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      varying float seed;
      uniform float time, night, ice;
      float oval(vec2 v, vec2 size){
        return 1. - smoothstep(.87, 1.05, length(v / size));
      }
      void main(){
        float t = time + seed;
        float x = p.x, y = p.y + .009*sin(19.*x+t*3.);
        float wave = sin(t*6. + x*7.);
        y -= wave * .13 * smoothstep(.0,.55,-x);
        float body = oval(vec2(x-.055,y),vec2(.36,.102+.065*x));
        float fins = oval(vec2(x-.05,abs(y)-.108+.4*x),vec2(.092,.053));
        float tail = oval(vec2(x+.336,y),vec2(.15,.032));
        tail += oval(vec2(x+.475,abs(y)-.055),vec2(.095,.052));
        float eye = oval(vec2(x-.303,abs(y)-.064),vec2(.018,.015));
        float pattern = sin(21.*x+seed)+cos(34.*y+seed)+sin(31.*(x+y));
        vec3 base = mix(vec3(1.,.85,.58),vec3(1.,.13,.012),smoothstep(-.5,.2,pattern));
        if (fract(seed) < .33) base = mix(vec3(1.,.56,.043),vec3(.88,.21,.02),smoothstep(.0,1.,pattern));
        if (fract(seed) > .65) base = mix(base,vec3(.022,.052,.087),smoothstep(.6,1.,-pattern));
        base *= .74 + .3*cos(y*24.) + .13*sin(33.*x+time*2.);
        base = mix(base,vec3(.008),eye);
        float mask = max(body,.62*min(1.,max(tail,fins)));
        float shadow = oval(p-vec2(-.04,-.08),vec2(.46,.147));
        float age = fract(t*.37);
        float ring = abs(length(p-vec2(.32-age*.56,0.)) - .46*age);
        float ripple = (1.-smoothstep(.004,.023,ring)) * sin(age*3.14159);
        float wake = (1.-smoothstep(.005,.028,abs(abs(p.y)-(.42-x)*.32))) *
          smoothstep(-.74,-.1,x)*(1.-smoothstep(.22,.42,x));
        float shine = .36*ripple + .19*wake;
        float alpha = max(mask*.86,shadow*.34) + shine;
        if(alpha < .015) discard;
        vec3 color = mix(vec3(.006,.076,.09),base,mask);
        color = mix(color,vec3(.86,1.,1.),shine/max(alpha,.01));
        gl_FragColor = vec4(color * (1.-night*.64), min(.92,alpha)*(1.-smoothstep(0.,.4,ice)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new InstancedMesh(new PlaneGeometry(1.55, 1.1), material, count);
  mesh.geometry.setAttribute("phase", new InstancedBufferAttribute(Float32Array.from(fish, f => f.phase), 1));
  mesh.position.set(POND.x, .089, POND.z);
  mesh.frustumCulled = false;
  return { fish, mesh, transform: new Object3D() };
}

export function Koi() {
  const school = useMemo(shoal, []);
  const clock = useRef(0);
  useDispose(() => {
    school.mesh.geometry.dispose(); school.mesh.material.dispose(); school.mesh.dispose();
  }, [school]);
  useFrame(({ camera }, delta) => {
    const { mesh, transform, fish } = school;
    mesh.visible = pondIce.value < .4 && camera.position.distanceToSquared(mesh.position) < 46 * 46;
    if (!mesh.visible) return;
    const dt = Math.min(.08, delta), t = clock.current += dt;
    fish.forEach((f, i) => {
      const a = f.angle, c = Math.cos(a), s = Math.sin(a);
      const r = f.radius + Math.sin(t * .28 + f.phase) * .68 - f.dive;
      const x = r * c, z = r * s;
      const startled = !playerState.fly && Math.hypot(POND.x + x - playerState.x, POND.z + z - playerState.z) < 3;
      const diveRate = ((startled ? 1.7 : 0) - f.dive) * (startled ? 2 : .6);
      f.dive += diveRate * dt;
      const radial = .68 * .28 * Math.cos(t * .28 + f.phase) - diveRate;
      const tangent = f.speed * (1 + f.dive + .23 * Math.sin(f.phase + t));
      f.angle += dt * tangent / r;
      transform.position.set(x, 0, z);
      transform.rotation.set(-Math.PI / 2, -a - Math.atan2(tangent, radial), 0, "YXZ");
      transform.scale.setScalar(f.size);
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={school.mesh} dispose={null} />;
}
