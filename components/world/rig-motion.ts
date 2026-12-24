import { Bone, Color, type InstancedMesh, Matrix4, type Camera } from "three";
import type { Rig } from "./companions";

export type Pose = "Wave" | "Walking" | "Idle";
// A mechanical rig needs no skin weights. Each shell follows one bone exactly.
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
  t: number, happy: boolean, pose: Pose) {
  const {joints:j,parts,matrix}=rig;
    if (j.hips) {
      const stride=pose==="Walking"?Math.sin(t*9):0;
      const wave=pose!=="Walking" && (happy || (pose==="Wave" && t%6<2.8));
      j.hips.position.y=.96+.035*Math.abs(stride);
      j.spine.rotation.y=stride*.1;
      j.chest.rotation.x=.016*Math.sin(t*2);
      j.neck.rotation.x=happy?.09*Math.sin(t*8):0;
      j.head.rotation.z=.055*Math.sin(t*1.7);
      for (const s of [-1,1]) {
        const raised=wave && s===1;
        j["arm"+s].rotation.set(raised?0:s*stride*.42,0,raised?1.05:s*.15);
        j["elbow"+s].rotation.set(-.24,0,raised?1.89+.24*Math.sin(t*7):0);
        j["wrist"+s].rotation.z=raised?.25*Math.sin(t*7):0;
        for(let k=0;k<5;k++) j["digit"+s+"_"+k].rotation.x=raised?0:-.48;
        j["leg"+s].rotation.x=-s*stride*.57;
        const bend=Math.max(0,-s*stride)*.62;
        j["knee"+s].rotation.x=bend;
        j["foot"+s].rotation.x=s*stride*.57-bend;
      }
    } else {
      const p=m.position;
      j.head.rotation.y=Math.max(-.72,Math.min(.72,Math.atan2(camera.position.x-p.x,camera.position.z-p.z)));
      j.head.rotation.z=happy?.32*Math.sin(t*9):.08;
      j.body.position.y=.26+(happy?.14*Math.abs(Math.sin(t*7)):0);
      j.tail.rotation.y=1+.57*Math.sin(t*(happy?10:2)+p.x);
      j.tip.rotation.x=.3*Math.cos(t*3);
    }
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
