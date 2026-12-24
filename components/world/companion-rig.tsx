"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { type InstancedMesh } from "three";
import { cat, humanoid, pets, type Rig } from "./companions";
import { BASE } from "./architecture";
import { GlbCats } from "./people-cats";

import { animateRig, buildRig, type Pose } from "./rig-motion";
export type { Pose } from "./rig-motion";
const aria = humanoid();
const cats = pets.map(cat);

/** Museum visitors share ARIA's original design in their own colours. */
export const visitorRigs = [["#e3a857", "#ffd27a"], ["#7fa8b8", "#bff1ff"], ["#b5654a", "#ffc2a3"], ["#6f9a78", "#c8ffd2"]].map(([shell, light]) => {
  const rig = humanoid();
  for (const part of rig.shells) {
    if (part.color === "#f1f3ec") part.color = shell;
    if (part.color === "#4fffe4") part.color = light;
  }
  return rig;
});

/** The owner does not want robots: only the cats are drawn. Human characters replace the rest. */
export function Companion(props:{data?:Rig;pose?:Pose;phase?:number}) {
  return props.data && cats.includes(props.data) ? <RigBody {...props} /> : null;
}

function RigBody({data=aria,pose="Idle",phase=0}:{data?:Rig;pose?:Pose;phase?:number}) {
  const mesh = useRef<InstancedMesh>(null);
  const pet=pets[cats.indexOf(data)];
  const rig=useMemo(()=>buildRig(data),[data]);
  const timer=useThree(state=>state.clock);
  const reactUntil=useRef(0);
  useFrame(({clock,camera})=>{
    const m=mesh.current;
    if (!m) return;
    if (pet && camera.position.distanceToSquared(m.position)>32*32) {
      m.visible=false;
      return;
    }
    m.visible=true;
    const t=clock.elapsedTime;
    const happy=t<reactUntil.current;
    animateRig(rig,m,camera,t+phase,happy,pose);
  });
  return <instancedMesh ref={mesh} args={[undefined,undefined,rig.parts.length]}
    position={pet?[pet.x,BASE+.05,pet.z]:[0,0,0]}
    onClick={event=>{
      reactUntil.current=timer.elapsedTime+2.5;
      if(pet) event.stopPropagation();
    }}
    onPointerOver={()=>{document.body.style.cursor="pointer";}}
    onPointerOut={()=>{document.body.style.cursor="";}}>
    <sphereGeometry args={[.5,16,12]} />
    <meshStandardMaterial metalness={pet?0:.32} roughness={pet?.94:.36} />
  </instancedMesh>;
}

/** The owner's own cats, Pip and Saffron. */
export function MuseumPets() {
  return <GlbCats />;
}
