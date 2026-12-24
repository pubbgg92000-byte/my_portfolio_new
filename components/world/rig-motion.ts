import { Bone, Color, type InstancedMesh, Matrix4, type Camera } from "three";
import type { Rig } from "./companions";

// The cats need no skin weights. Each shell follows one bone exactly.
export function buildRig(data: Rig) {
  const joints: Record<string,Bone> = { "": new Bone() };
  for (const {name,parent,offset} of data.bones) {
    const joint = new Bone();
    joint.name = name;
    joint.position.set(...offset);
    joints[parent].add(joint);
    joints[name] = joint;
  }
  const parts = data.shells.map(({joint,offset,size,color}) => ({
    bone:joints[joint], local:new Matrix4().makeScale(...size).setPosition(...offset), color:new Color(color),
  }));
  return {joints,parts,matrix:new Matrix4()};
}

export function animateRig(rig: ReturnType<typeof buildRig>, m: InstancedMesh, camera: Camera,
  t: number, happy: boolean) {
  const {joints:j,parts,matrix}=rig;
    const p=m.position;
    j.head.rotation.y=Math.max(-.72,Math.min(.72,Math.atan2(camera.position.x-p.x,camera.position.z-p.z)));
    j.head.rotation.z=happy?.32*Math.sin(t*9):.08;
    j.body.position.y=.26+(happy?.14*Math.abs(Math.sin(t*7)):0);
    j.tail.rotation.y=1+.57*Math.sin(t*(happy?10:2)+p.x);
    j.tip.rotation.x=.3*Math.cos(t*3);
    j[""].updateMatrixWorld(true);
    const paint=!m.instanceColor;
    parts.forEach(({bone,local,color},i)=>{
      m.setMatrixAt(i,matrix.multiplyMatrices(bone.matrixWorld,local));
      if (paint) m.setColorAt(i,color);
    });
    if(m.instanceColor && paint) m.instanceColor.needsUpdate=true;
    m.instanceMatrix.needsUpdate=true;
    m.computeBoundingSphere();
}
