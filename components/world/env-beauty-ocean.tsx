"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BufferGeometry, CircleGeometry, Color, Float32BufferAttribute,
  type Mesh, type ShaderMaterial, type Points, type PointsMaterial, RingGeometry, SphereGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { boat } from "./afloat";
import { whaleMotion, oceanField } from "./beauty-ocean";
import { envState } from "./env-state";
import { useWaterMaterial } from "./env-water";
import { BEACH_RADIUS, SEA_LEVEL } from "./layout";
import { isPhone } from "./quality";
import { useDispose } from "./use-dispose";

// Concentrate rings in the surf and around the pier, then space them
// progressively farther apart. Inland the horizon needs only a flat disc.
function seaGrid(low: boolean) {
  const segments = low ? 112 : 240, rows = low ? 20 : 42;
  const grid = new RingGeometry(230,1800,segments,rows);
  const p = grid.attributes.position;
  for (let i=0; i<=rows; i++) {
    // Allocate the existing vertices to the breach zone instead of
    // increasing the triangle count across the whole horizon.
    const t=i/rows;
    const r=i===rows ? 1800 : i===0 ? 230 : t<.25 ? 262+152*t :
      t<.75 ? 300+56*(t-.25) : 328+7200*(t-.75)**2;
    for (let j=0; j<=segments; j++) {
      const a = Math.PI*(2*j/segments-1);
      const angle = a-.90*Math.sin(a)-Math.PI/2;
      p.setXYZ(i*(segments+1)+j,r*Math.cos(angle),r*Math.sin(angle),0);
    }
  }
  return grid;
}

// A tapered body with a pale pleated throat, swept flippers, dorsal fin
// and paired flukes. Bake the pieces into a single vertex-coloured mesh.
function humpback(low: boolean) {
  const pieces: BufferGeometry[] = [];
  const dark = new Color("#203748"), light = new Color("#d0dedb");
  function part(x:number,y:number,z:number,w:number,h:number,d:number,roll:number,yaw:number,body=false) {
    const g = new SphereGeometry(1,body ? (low ? 20 : 32) : 8,body ? 14 : 5);
    const p = g.attributes.position, colors = new Float32Array(p.count*3);
    const color = new Color();
    for (let i=0; i<p.count; i++) {
      const a=p.getX(i), b=p.getY(i), c=p.getZ(i);
      if (body) {
        const girth = .42 + .68/(1+Math.exp(-6*(a+.23)));
        p.setXYZ(i,a,b*girth+.13*a*a,c*girth);
      }
      const pale = body ? b < -.38 && a > -.35 : Math.abs(z)>1 && b<0;
      color.copy(pale ? light : dark).multiplyScalar(.88+.12*Math.sin(i*71)+(pale ? .12*Math.cos(c*33):0));
      color.toArray(colors,i*3);
    }
    g.scale(w,h,d).rotateZ(roll).rotateY(yaw).translate(x,y,z);
    g.computeVertexNormals();
    g.setAttribute("color",new Float32BufferAttribute(colors,3));
    g.setAttribute("flipper",new Float32BufferAttribute(new Float32Array(p.count).fill(x===.2 ? Math.sign(z) : 0),1));
    pieces.push(g);
  }
  part(0,0,0,6,1.42,1.42,0,0,true);
  part(-2.4,1,0,.63,.26,.09,-.87,0);
  for (const s of [-1,1]) {
    part(-5.93,.17,s*1.03,1.46,.12,.56,0,-s*1.94);
    part(.2,-.56,s*2.18,2.02,.16,.49,.15,s*.79);
    part(3.55,-.16,s*1.22,.12,.1,.08,0,0);
  }
  const mesh = mergeGeometries(pieces)!;
  pieces.forEach(g=>g.dispose());
  return mesh;
}

function Breach({ low, sea }: { low: boolean; sea: ShaderMaterial }) {
  const whale = useRef<Mesh>(null), mist = useRef<Points<BufferGeometry, PointsMaterial>>(null);
  const rig = useMemo(()=>{
    const body = humpback(low), spray = new BufferGeometry();
    const pos = new Float32BufferAttribute(new Float32Array((low ? 220 : 480)*3),3);
    spray.setAttribute("position",pos);
    return {body,spray,pos, motion:whaleMotion(), phase:{value:0}, effort:{value:0}};
  },[low]);
  useDispose(()=>{rig.body.dispose();rig.spray.dispose();},[rig]);
  useFrame(({camera},delta)=>{
    if (!whale.current || !mist.current) return;
    const {w,step}=rig.motion;
    const close=Math.hypot(camera.position.x-w.x,camera.position.z-w.z)<155;
    whale.current.visible=close;
    if (!close) {
      mist.current.visible=false;
      sea.uniforms.uWhale.value.w=0;
      sea.uniforms.uImpact.value.z=10;
      return;
    }
    step(Math.min(delta,.08),boat);
    rig.phase.value=w.phase;
    rig.effort.value=w.effort;
    whale.current.position.set(w.x,SEA_LEVEL+w.depth,w.z);
    whale.current.rotation.set(w.roll,-w.yaw,w.pitch,"YZX");
    sea.uniforms.uWhale.value.set(w.x,w.z,w.yaw,w.trail);
    sea.uniforms.uImpact.value.set(w.impactX,w.impactZ,w.age,w.strength);
    mist.current.visible=w.age<2.85;
    if (!mist.current.visible) return;
    const {pos}=rig;
    mist.current.position.set(w.impactX,SEA_LEVEL,w.impactZ);
    mist.current.rotation.y=-w.impactYaw;
    mist.current.material.opacity=(1-.7*envState.night)*Math.min(1,(2.85-w.age)*1.3);
    mist.current.material.size=.34+.19*Math.min(1,w.age);
    for (let i=0;i<pos.count;i++) {
      const a=i*2.39996, dt=w.age-(i%19)*.032;
      const crown=i%3!==0, speed=(1.7+(i%11)*.45)*w.strength;
      const r=crown ? .6+dt*speed*.75 : 1.1+dt*speed;
      const height=dt*(crown ? 4+i%5 : 6+i%6)*w.strength-4.905*dt*dt;
      // The head strikes first. Spray rolls back along the flank while
      // fine droplets carry on in the direction of travel.
      pos.setXYZ(i,Math.cos(a)*r+2.4-(i%19)*.29+1.45*dt,dt<0?-4:height,Math.sin(a)*r);
    }
    pos.needsUpdate=true;
  });
  return <>
    <mesh ref={whale} geometry={rig.body} visible={false}>
      <meshStandardMaterial vertexColors roughness={.29} onBeforeCompile={shader=>{
        shader.uniforms.beat=rig.phase;
        shader.uniforms.effort=rig.effort;
        shader.vertexShader=`
          attribute float flipper;
          uniform float beat, effort;
          mat2 turnWhale(float angle) {
            float c=cos(angle),s=sin(angle);
            return mat2(c,s,-s,c);
          }
        `+shader.vertexShader.replace("#include <beginnormal_vertex>",`
          #include <beginnormal_vertex>
          float tail=smoothstep(1.,6.,-position.x);
          mat2 flex=turnWhale(tail*(.22+.13*effort)*sin(beat-tail*1.35));
          mat2 flap=turnWhale(flipper*(.19+.32*sin(beat*.58+flipper*.37)-.24*effort));
          objectNormal.xy=flex*objectNormal.xy;
          objectNormal.yz=flap*objectNormal.yz;
        `).replace("#include <begin_vertex>",`
          #include <begin_vertex>
          transformed.xy=flex*(position.xy+vec2(1.,0.))-vec2(1.,0.);
          vec2 joint=vec2(-.35,flipper*1.1);
          transformed.yz=joint+flap*(transformed.yz-joint);
        `);
      }} />
    </mesh>
    <points ref={mist} geometry={rig.spray} visible={false} frustumCulled={false}>
      <pointsMaterial color="#e6faff" transparent opacity={.78} size={.45} depthWrite={false}
        onBeforeCompile={shader=>{
          shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>", `
            diffuseColor.a *= 1.-smoothstep(.03,.5,length(gl_PointCoord-.5));
            #include <opaque_fragment>
          `);
        }} />
    </points>
  </>;
}

export function Ocean() {
  const low = useMemo(()=>isPhone(),[]);
  const sea = useWaterMaterial({centre:[0,0], shore:BEACH_RADIUS+6, span:70, foam:true});
  const mesh = useRef<Mesh>(null);
  const field = useMemo(()=>({...oceanField(low?32:64), grid:seaGrid(low), flat:new CircleGeometry(1800,96)}),[low]);
  const last = useRef(-1);
  useDispose(()=>{field.texture.dispose();field.grid.dispose();field.flat.dispose();},[field]);
  useEffect(()=>{
    if (new URLSearchParams(location.search).get("ocean")!=="1") return;
    const id=requestAnimationFrame(()=>window.dispatchEvent(new CustomEvent("world:go",{detail:{
      id:"ocean",label:"Sunset pier",position:[-1.2,286],floor:.4,yaw:low ? 2.71 : 2.48,pitch:-.08,
    }})));
    return ()=>cancelAnimationFrame(id);
  },[low]);
  useFrame(({camera,clock})=>{
    if (!mesh.current) return;
    const near=Math.hypot(camera.position.x,camera.position.z)>185;
    mesh.current.geometry=near?field.grid:field.flat;
    sea.uniforms.uOcean.value=field.texture;
    if (clock.elapsedTime-last.current >= (near ? 1/(low?16:24) : .25)) {
      field.update(clock.elapsedTime);
      last.current=clock.elapsedTime;
    }
  });
  return <>
    <mesh ref={mesh} rotation-x={-Math.PI/2} position-y={SEA_LEVEL} geometry={field.flat} material={sea} dispose={null}/>
    <Breach low={low} sea={sea}/>
  </>;
}
