import * as T from "three";
import { BASE, UPPER, parts } from "./architecture";
import { pets, cat } from "./companions";
import { buildRig } from "./rig-motion";
import { span } from "./walk-route";
import { projects, experiments } from "../../content/projects/projects";

/** The lightweight walk has eight upstairs frames, grouped by room; the full list is in the directory. */
const UPSTAIRS = ["forest-life","3d-animal-world","studioflow","nexadesk","snowdesk","mood-clock","interview-coach","openflow"];
export const collection = [...projects,...UPSTAIRS.flatMap(slug=>experiments.find(e=>e.slug===slug)??[])];
export const rooms = ["Engineering","Design & web","Applications","Photography","Digital worlds","Business apps","Screens & desktops","AI tools"];

export function buildScene() {
  const scene=new T.Scene();
  scene.background=new T.Color("#c6e5ef");
  scene.add(new T.HemisphereLight(0xfff9ee,0xe0d4c3,1.95));
  const sun=new T.DirectionalLight(0xffedd2,1.35);
  sun.position.set(-6,10,5);
  scene.add(sun);
  const plan=new T.Group();
  plan.scale.set(span,1,span);
  scene.add(plan);
  const stone=new T.MeshStandardMaterial({roughness:.87});
  for(const shape of ["box","column"] as const) {
    // Skip all exterior ornament, shells behind the walls and the podium steps.
    const items=parts.filter(p=>p.shape===shape && p.center[1]<20 && p.center[2]<-5.9 && Math.abs(p.center[0])<=32);
    const geometry=shape==="box"?new T.BoxGeometry():new T.CylinderGeometry(.5,.5,1,16);
    const batch=new T.InstancedMesh(geometry,stone,items.length);
    const dummy=new T.Object3D();
    items.forEach((part,i)=>{
      dummy.position.set(...part.center);
      dummy.rotation.x=part.tilt;
      dummy.scale.set(...part.size);
      dummy.updateMatrix();
      batch.setMatrixAt(i,dummy.matrix);
      batch.setColorAt(i,new T.Color(part.color));
    });
    plan.add(batch);
  }
  // Close the south vestibule with a teal glass wall for the indoor-only tour.
  function block(x:number,y:number,z:number,w:number,h:number,d:number,color:string) {
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color}));
    mesh.position.set(x,y,z);
    plan.add(mesh);
  }
  block(0,5.25,-6,7,7.5,.25,"#21494b");
  for(const x of [-3,0,3]) block(x,5.25,-6.16,.055,7.5,.06,"#c79155");
  const floor=document.createElement("canvas");
  floor.width=floor.height=256;
  const fc=floor.getContext("2d")!;
  fc.fillStyle="#e6ded0";fc.fillRect(0,0,256,256);
  fc.strokeStyle="#beb7a8";fc.lineWidth=2;fc.strokeRect(0,0,256,256);
  fc.fillStyle="#91826d";fc.fillRect(0,0,7,7);
  const tile=new T.CanvasTexture(floor);
  tile.colorSpace=T.SRGBColorSpace;tile.wrapS=tile.wrapT=T.RepeatWrapping;
  function slab(x:number,z:number,y:number,w:number,d:number) {
    const tex=tile.clone();tex.repeat.set(w/2,d/2);
    const m=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshStandardMaterial({map:tex}));
    m.rotation.x=-Math.PI/2;m.position.set(x,y+.008,z);plan.add(m);
  }
  slab(0,-24,BASE,64,36);
  for(const s of [-1,1]) slab(s*18,-24,UPPER,28,36);
  slab(0,-10,UPPER,8,8);slab(0,-37,UPPER,8,10);
  tile.dispose();
  const colors=["#195653","#374464","#874638","#594365","#386151","#244663","#60412e","#3b415b"];
  function panel(x:number,y:number,z:number,yaw:number,w:number,h:number,title:string,
                 subtitle:string,room:number,index=-1) {
    const c=document.createElement("canvas");c.width=768;c.height=index<0?160:452;
    const ctx=c.getContext("2d")!;
    ctx.fillStyle=colors[room];ctx.fillRect(0,0,c.width,c.height);
    ctx.strokeStyle="#efcd88";ctx.lineWidth=3;ctx.strokeRect(9,9,750,c.height-18);
    ctx.textAlign="center";
    const img=index>=0?collection[index]?.image?.src:null;
    if(index>=0 && !img) {
      for(let j=0;j<9;j++) {
        ctx.strokeStyle=j%2?"#fad699":"#9adfd1";ctx.lineWidth=5;
        ctx.beginPath();ctx.ellipse(384,159,90+j*18,107-j*8,index*.5+j*.25,0,Math.PI*2);ctx.stroke();
      }
    }
    ctx.fillStyle="#f8d691";ctx.font="600 23px sans-serif";ctx.fillText(subtitle,384,c.height-100,700);
    ctx.fillStyle="#fff9eb";ctx.font="bold 46px Georgia";ctx.fillText(title,384,c.height-43,710);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
    if(img) {
      const image=new Image();
      image.onload=()=>{
        const ratio=Math.min(712/image.width,274/image.height);
        ctx.fillStyle=colors[room];ctx.fillRect(16,16,736,299);
        ctx.drawImage(image,384-image.width*ratio/2,163-image.height*ratio/2,image.width*ratio,image.height*ratio);
        tex.needsUpdate=true;
      };
      image.src=img;
    }
    const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex}));
    m.position.set(x,y,z);m.rotation.y=yaw;
    if(index>=0) m.userData.work=index;
    plan.add(m);
  }
  for(let i=0;i<8;i++) {
    const side=i%4<2?-1:1, y=i<4?BASE:UPPER;
    panel(side*15.6,y+6.65,i%2?-33:-15,-side*Math.PI/2,5.8,1.6,rooms[i],"GALLERY   /   0"+(i+1),i);
  }
  panel(0,BASE+4,-41.25,0,13,3,"Arvind M","PORTFOLIO MUSEUM    /    HYDERABAD",0);
  panel(0,UPPER+4,-41.25,0,13,3,"Experiments","05 — 08     /     UPPER GALLERIES",1);
  panel(0,UPPER+4,-6.4,Math.PI,13,3,"Portfolio Museum","HYDERABAD     /     INDIA",0);
  collection.forEach((item,i)=>{
    const upper=i>=projects.length, n=upper?i-projects.length:i;
    const side=n<4?-1:1;
    const room=(upper?4:0)+Math.floor(n/2);
    panel(side*31.16,(upper?UPPER:BASE)+3.65,[-11,-19,-28,-36][n%4],-side*Math.PI/2,6,4.8,
      item.title,item.category.toUpperCase(),room,i);
  });
  const sphere=new T.SphereGeometry(.5,14,10);
  const blob=()=>{
    const shadow=new T.Mesh(new T.CircleGeometry(.45,24),new T.MeshBasicMaterial({color:0x403328,transparent:true,opacity:.17}));
    shadow.rotation.x=-Math.PI/2;
    scene.add(shadow);
    return shadow;
  };
  const cats=pets.map(cat).map((data,i)=>{
    const rig=buildRig(data);
    const mesh=new T.InstancedMesh(sphere,new T.MeshStandardMaterial({roughness:.9}),rig.parts.length);
    mesh.userData.actor=i+1;mesh.scale.setScalar(1.42);
    scene.add(mesh);
    return {mesh,rig,shadow:blob(),until:0};
  });
  return {scene,cats,guideShadow:blob()};
}
