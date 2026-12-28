"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BufferGeometry, Float32BufferAttribute, type Group, MeshStandardMaterial } from "three";
import { isPhone } from "./quality";
import { arch, bridge, brookWidth, brookX, rails, stepHeight, stones } from "./beauty-pond";
import { boxAt, merge, painted } from "./env-geom";
import { NOISE } from "./env-glsl";
import { useWaterMaterial } from "./env-water";
import { useDispose } from "./use-dispose";

function footbridge() {
  const parts: BufferGeometry[] = [];
  const { x, z, half, width } = bridge;
  const plank = (a: number, b: number, y: number, thick: number, depth: number, offset: number, color: string) => {
    const mid = (a+b)/2, h = (arch(a)+arch(b))/2;
    const g = boxAt(Math.hypot(b-a,arch(b)-arch(a)), thick, depth, 0,0,0);
    g.rotateZ(Math.atan2(arch(b)-arch(a),b-a)).translate(mid,h+y,z+offset);
    parts.push(painted(g,color));
  };
  for (let i=0; i<32; i++) {
    const a = x-half+i*half/16;
    plank(a, a+half/16-.009, -.064,.13,width,0, ["#a4683c","#b37c4f","#955732","#ac7044"][i%4]);
  }
  for (const rail of rails) {
    const offset = (rail.minZ+rail.maxZ)/2-z;
    for (let i=0; i<=6; i++) {
      const a = rail.minX+1.2*i;
      parts.push(painted(boxAt(.16,1.17,.16,a,arch(a)+.41,z+offset),"#52342b"));
      parts.push(painted(boxAt(.19,.065,.19,a,arch(a)+1,z+offset),"#bd9253"));
      if (i===6) continue;
      plank(a,a+1.2,.91,.106,.14,offset,"#8e482a");
      plank(a,a+1.2,.44,.066,.075,offset,"#603426");
      plank(a,a+1.2,-.18,.23,.15,offset,"#48302a");
    }
  }
  for (const [j,s] of stones.entries()) {
    const pos: number[] = [], idx: number[] = [];
    for (const [k,r] of [.98,.78,.28,0].entries()) for (let i=0; i<10; i++) {
      const a = i*Math.PI/5 + j, f = r*(1+.036*Math.sin(3*a+j));
      const y = k===0 ? -.07 : s.height>.7 ? s.height*[0,.66,.96,1][k] : stepHeight(s.height,r);
      pos.push(s.x+Math.cos(a)*s.radius*f, y, s.z+Math.sin(a)*s.radius*f);
      const p = k*10+i, q = k*10+(i+1)%10;
      if (k) idx.push(p-10,p,q, p-10,q,q-10);
    }
    const g = new BufferGeometry();
    g.setAttribute("position",new Float32BufferAttribute(pos,3));
    g.setAttribute("uv",new Float32BufferAttribute(new Float32Array(pos.length/3*2),2));
    g.setIndex(idx); g.computeVertexNormals();
    parts.push(painted(g,["#807968","#676f64","#858475","#656259"][j%4]));
  }
  return merge(parts);
}

function stream(margin = 0) {
  const pos: number[] = [], index: number[] = [];
  for (let i=0; i<=64; i++) {
    const z = -10+i*22/64, x = brookX(z), w = (brookWidth(z)+margin)*Math.min(1,(12-z)*.75);
    const y = margin ? .058 : .081+.001*(z+10);
    pos.push(x-w,y,z,x+w,y,z);
    const n = i*2;
    if (i) index.push(n-2,n,n+1,n-2,n+1,n-1);
  }
  const g = new BufferGeometry();
  g.setAttribute("position",new Float32BufferAttribute(pos,3)); g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function woodAndStone() {
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: .84 });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = "varying vec3 localPoint;\n" + shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nlocalPoint = position;");
    shader.fragmentShader = "varying vec3 localPoint;\n" + NOISE + shader.fragmentShader.replace("#include <color_fragment>", `
      #include <color_fragment>
      vec2 uvStone = localPoint.xz + localPoint.y*vec2(.41,.87);
      if (diffuseColor.r > diffuseColor.g*1.45) {
        float grain = eNoise(uvStone * vec2(65.,4.));
        diffuseColor.rgb *= .75+.48*grain;
      } else {
        float grain = eNoise(uvStone*26.);
        float moss = smoothstep(.46,.78,eNoise(uvStone*2.)+.17*grain);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.105,.16,.046),moss*.72);
        diffuseColor.rgb *= (.63+.78*grain)*(.63+.48*smoothstep(.04,.54,localPoint.y));
      }
    `);
  };
  return mat;
}

export function PondCrossing() {
  const assets = useMemo(() => ({
    land: footbridge(), water: stream(), bank: stream(.32),
    gravel: new MeshStandardMaterial({color:"#938770",roughness:1}),
    mat: woodAndStone(),
  }), []);
  const water = useWaterMaterial({centre:[bridge.x,bridge.z],shore:13,span:1,pond:true,
    shallow:"#52acac",deep:"#276d76",waveAmp:.68,freezes:true});
  water.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace("vec3 N = normalize", `
      // A flow map: quick in the middle, slow along the banks, round the posts of the bridge. The ripples are carried along
      // it in two turns that fade into each other, so the pattern never stretches.
      float middle = 1.-smoothstep(.3,2.2,abs(vW.x-(${bridge.x.toFixed(2)})));
      vec2 stream = vec2(.22*sin(vW.z*.9+vW.x), -(.35+1.25*middle));
      float turn = fract(uTime*.45), again = fract(uTime*.45+.5);
      vec2 grain = vec2(5.,2.);
      float flow = mix(eNoise((vW.xz-stream*turn*2.2)*grain),eNoise((vW.xz-stream*again*2.2)*grain+17.),abs(turn*2.-1.))-.5;
      g += vec2(flow*.14, .031*sin(vW.z*12.+flow*7.+uTime*5.));
      vec3 N = normalize`).replace("gl_FragColor = vec4(col, cover);", `
      float foam = smoothstep(.2,.48,flow) * (.22 + .56*smoothstep(9.,11.,vW.z));
      gl_FragColor = vec4(col + foam*(1.-uIce)*(.14+uAmbient), cover);`);
  };
  useDispose(() => {
    assets.bank.dispose(); assets.gravel.dispose();
    assets.land.dispose(); assets.water.dispose(); assets.mat.dispose();
  },[assets]);
  // Across the island the bridge is a few pixels behind the trees, and on a phone it is that small from the avenue.
  const root = useRef<Group>(null), reach = useMemo(() => isPhone() ? 75 : 180, []);
  useFrame(({ camera }) => {
    if (root.current) root.current.visible = Math.hypot(camera.position.x - bridge.x, camera.position.z - bridge.z) < reach;
  });
  return <group ref={root} dispose={null}>
    <mesh geometry={assets.land} material={assets.mat} receiveShadow />
    <mesh geometry={assets.bank} material={assets.gravel} receiveShadow />
    <mesh geometry={assets.water} material={water} />
  </group>;
}
