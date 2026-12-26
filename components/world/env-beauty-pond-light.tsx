"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { CircleGeometry, Mesh, ShaderMaterial, Vector3 } from "three";
import { NOISE } from "./env-glsl";
import { envUniforms } from "./env-state";
import { pondIce } from "./env-water";
import { POND } from "./layout";
import { playerState } from "./player-state";
import { useDispose } from "./use-dispose";

// Low-cost reflection of the wooded bank. Sample its silhouette along the
// reflected eye ray rather than rendering the city a second time.
export function PondLight() {
  const surface = useMemo(() => {
    const uniforms = { ...envUniforms, ice: pondIce, stepWave: { value: new Vector3(0,0,10) } };
    const material = new ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: `
        varying vec3 point;
        void main(){
          point = (modelMatrix * vec4(position,1.)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(point,1.);
        }`,
      fragmentShader: `
        ${NOISE}
        uniform float uTime, uNight, ice;
        uniform vec3 uSunDir, uSunColor, stepWave;
        varying vec3 point;
        void main(){
          vec2 p = point.xz - vec2(${POND.x}.,${POND.z}.);
          vec3 eye = normalize(cameraPosition - point);
          float t = uTime;
          vec2 waves = vec2(eNoise(p*1.6+t*.53),eNoise(p*2.1-t*.49))-.5;
          waves = .082*waves + .009*cos(p.yx*9.+waves*5.+t*2.);
          vec2 offset = point.xz - stepWave.xy;
          float d = length(offset);
          float front = d-stepWave.z*1.65;
          float crest = sin(front*23.) * exp(-abs(front)*3.) * (1.-smoothstep(.1,2.,stepWave.z));
          waves += .11 * crest * offset / max(.01,d);
          vec3 r = reflect(-eye,normalize(vec3(waves.x,1.,waves.y)));
          float b = dot(p,r.xz), a = max(.001,dot(r.xz,r.xz));
          float dist = (sqrt(max(0.,b*b+a*(625.-dot(p,p))))-b)/a;
          vec2 bank = p + r.xz*dist;
          float h = 5.3 + 1.7*sin(bank.x*.84) + 1.3*cos(bank.y*1.19) + .4*sin(bank.x*5.);
          float leaves = (1.-smoothstep(h-1.,h+1.,dist*r.y))*smoothstep(.4,2.,dist*r.y);
          float shine = pow(max(0.,dot(r,uSunDir)),160.);
          float edge = 1.-smoothstep(17.75,18.,length(p));
          vec3 col = mix(vec3(.035,.19,.21),vec3(.016,.086,.047),leaves);
          col += vec3(.72,.93,1.)*max(0.,crest) + uSunColor*shine;
          float alpha = .14 + .29*leaves + .36*abs(crest) + .35*shine;
          gl_FragColor = vec4(col*(1.-.68*uNight),edge*min(.84,alpha)*(1.-smoothstep(0.,.4,ice)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new Mesh(new CircleGeometry(POND.radius,48).rotateX(-Math.PI/2), material);
    mesh.position.set(POND.x,.091,POND.z);
    mesh.renderOrder = 2;
    return {mesh, wave:uniforms.stepWave.value};
  },[]);
  useDispose(() => {
    surface.mesh.geometry.dispose(); surface.mesh.material.dispose();
  },[surface]);
  useFrame(({camera},dt) => {
    const { mesh, wave } = surface, v = playerState;
    mesh.visible = pondIce.value < .4 && camera.position.distanceToSquared(mesh.position) < 48**2;
    wave.z += dt;
    if (!v.fly && wave.z > .86 && v.speed > .1 && Math.hypot(v.x-POND.x,v.z-POND.z)<18.8) wave.set(v.x,v.z,0);
  });
  return <primitive object={surface.mesh} dispose={null} />;
}
