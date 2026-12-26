"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BufferGeometry, CircleGeometry, Color, Float32BufferAttribute,
  type Mesh, type Points, type PointsMaterial, RingGeometry, SphereGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { breachPeriod, impactTime, landing, oceanField } from "./beauty-ocean";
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
    const r = i === rows ? 1800 : i === 0 ? 230 : 264+340*(i/(rows-1))**2;
    for (let j=0; j<=segments; j++) {
      const angle = Math.PI*2*j/segments;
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

function Breach({ low }: { low: boolean }) {
  const whale = useRef<Mesh>(null), mist = useRef<Points<BufferGeometry, PointsMaterial>>(null);
  const rig = useMemo(()=>{
    const body = humpback(low), spray = new BufferGeometry();
    const pos = new Float32BufferAttribute(new Float32Array((low ? 220 : 480)*3),3);
    spray.setAttribute("position",pos);
    return {body,spray,pos};
  },[low]);
  useDispose(()=>{rig.body.dispose();rig.spray.dispose();},[rig]);
  useFrame(({clock,camera})=>{
    if (!whale.current || !mist.current) return;
    const t = clock.elapsedTime%breachPeriod, age=t-impactTime;
    const close = Math.hypot(camera.position.x-landing[0],camera.position.z-landing[1])<155;
    whale.current.visible=close && age<1.1;
    mist.current.visible=close && age>-.1 && age<2;
    if (whale.current.visible) {
      // Travel across the sightline, with the nose leading into the sea.
      const u=t/impactTime;
      whale.current.position.set(landing[0]+age*2.7,SEA_LEVEL-5.7+t*(12.85-4.905*t),landing[1]+age*3.4);
      whale.current.rotation.set(u*.95,-.90,1.05-1.58*u,"YZX");
    }
    if (!mist.current.visible) return;
    const {pos}=rig;
    mist.current.material.opacity=(1-.7*envState.night)*Math.min(1,(2-age)*1.6);
    mist.current.material.size=.45+.16*Math.min(1,Math.max(0,age));
    for (let i=0;i<pos.count;i++) {
      const a=i*2.39996, dt=age+.1-(i%19)*.028, speed=1.7+(i%11)*.35;
      const crown=i%3!==0;
      const r=crown ? .6+dt*speed*.66 : 1.1+dt*speed;
      pos.setXYZ(i,Math.cos(a)*r,dt<0?-4:dt*(crown ? 4+i%5 : 6+i%6)-4.905*dt*dt,Math.sin(a)*r*.76);
    }
    pos.needsUpdate=true;
  });
  return <>
    <mesh ref={whale} geometry={rig.body} visible={false}>
      <meshStandardMaterial vertexColors roughness={.29} />
    </mesh>
    <points ref={mist} geometry={rig.spray} position={[landing[0],SEA_LEVEL,landing[1]]} visible={false} frustumCulled={false}>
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
      id:"ocean",label:"Sunset pier",position:[-1.2,286],floor:.4,yaw:low ? 2.44 : 2.26,pitch:-.08,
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
    <Breach low={low}/>
  </>;
}
