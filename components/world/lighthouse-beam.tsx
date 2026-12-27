"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, CylinderGeometry, DoubleSide, type Mesh, ShaderMaterial } from "three";
import { envUniforms } from "./env-state";
import { useDispose } from "./use-dispose";

/** How far the light carries in the air (m), and how wide it has become by then. */
const REACH = 72, WIDE = 5.2;

/** The turning light of the lighthouse: brightest at the lamp, thinning out with distance and towards its edges, and off by day. */
export function LighthouseBeam() {
  const ref = useRef<Mesh>(null);
  const kit = useMemo(() => {
    const geometry = new CylinderGeometry(WIDE, .55, REACH, 28, 6, true).translate(0, REACH / 2, 0).rotateX(Math.PI / 2);
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, blending: AdditiveBlending, uniforms: { uNight: envUniforms.uNight, uWet: envUniforms.uWet },
      vertexShader: /* glsl */ `varying vec3 vNormalV, vEye; varying float vAlong;
        void main() { vec4 p = modelViewMatrix * vec4(position, 1.); vNormalV = normalMatrix * normal; vEye = -p.xyz; vAlong = position.z / ${REACH.toFixed(1)}; gl_Position = projectionMatrix * p; }`,
      fragmentShader: /* glsl */ `varying vec3 vNormalV, vEye; varying float vAlong; uniform float uNight, uWet;
        void main() {
          // Through the middle of the cone the eye looks along more lit air than at its edge.
          float deep = abs(dot(normalize(vNormalV), normalize(vEye)));
          float a = pow(deep, 1.8) * pow(1. - vAlong, 1.7) * (.15 + .07 * uWet) * uNight * uNight;
          gl_FragColor = vec4(vec3(1., .93, .74) * a, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    return { geometry, material };
  }, []);
  useDispose(() => { kit.geometry.dispose(); kit.material.dispose(); }, [kit]);
  useFrame((_, delta) => {
    if (!ref.current) return;
    ref.current.rotation.y += Math.min(delta, .1) * .8;
    ref.current.visible = envUniforms.uNight.value > .04;
  });
  return <mesh ref={ref} geometry={kit.geometry} material={kit.material} position-y={22.6} />;
}
