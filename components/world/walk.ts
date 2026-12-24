import * as T from "three";
import { BASE, UPPER } from "./architecture";
import { animateRig } from "./rig-motion";
import { pets } from "./companions";
import { buildScene, collection, rooms } from "./walk-scene";
import { interfaceHTML } from "./walk-ui";
import { point, walk, route, span, onStairs, type Point } from "./walk-route";

const destinations=[
  {name:"Lobby",p:point(0,-8),angle:0},
  {name:"Upper landing",p:point(0,-36,true),angle:Math.PI},
  ...rooms.map((name,i)=>({name:"0"+(i+1)+" · "+name,
    p:point(i%4<2?-23:23,i%2?-32:-15,i>=4),angle:i%4<2?Math.PI/2:-Math.PI/2})),
];
const order=[0,2,3,4,5,1,6,7,8,9];
const distance=(a:Point,b:Point)=>Math.hypot(b.x-a.x,b.z-a.z);
const heading=(a:Point,b:Point)=>Math.atan2(a.x-b.x,a.z-b.z);
function advance(a:Point,path:Point[],step:number) {
  while(path.length) {
    const b=path[0],d=distance(a,b);
    if(d>step) return point(a.x+(b.x-a.x)*step/d,a.z+(b.z-a.z)*step/d,a.y>6);
    a=path.shift()!;step-=d;
  }
  return a;
}

export function mountWalk(root:HTMLElement) {
  root.innerHTML=interfaceHTML;
  const el=(s:string)=>root.querySelector<HTMLElement>(s)!;
  const card=el(".card"), select=root.querySelector("select")!;
  const controller=new AbortController(), opts={signal:controller.signal};
  const rendererCanvas=document.createElement("canvas");
  const context=rendererCanvas.getContext("webgl2",{antialias:true,alpha:false});
  if(!context) {
    root.textContent="This museum needs WebGL 2. Open it in a hardware-accelerated browser, or use the portfolio directory.";
    return;
  }
  const renderer=new T.WebGLRenderer({canvas:rendererCanvas,context});
  el("#arvindWalk").append(rendererCanvas);
  const {scene,characters}=buildScene();
  const camera=new T.PerspectiveCamera(68,1,.08,165);
  const ray=new T.Raycaster();
  const keys=new Set<string>();
  let visitor=point(0,-8),robot=point(0,-11),yaw=0,pitch=-.04,time=0;
  let steps:Point[]=[],lead:Point[]=[],target=-1,auto=false,turnTo:number|null=null;
  let joyX=0,joyY=0,petIndex=0;
  function resize() {
    const {clientWidth:w,clientHeight:h}=el("#arvindWalk");
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(1.3,devicePixelRatio,Math.sqrt(1800000/(w*h))));
    renderer.setSize(w,h,false);
  }
  resize();
  window.addEventListener("resize",resize,opts);

  type Action=[string,()=>void];
  function close(){card.hidden=true;}
  function show(label:string,title:string,body:string,...actions:Action[]) {
    card.hidden=false;
    el(".card small").textContent=label;
    el("h2").textContent=title;
    el(".card p").textContent=body;
    const row=el(".actions");row.replaceChildren();
    actions.push(["Close",close]);
    actions.forEach(([text,run],i)=>{
      const btn=document.createElement("button");btn.textContent=text;
      if(!i) btn.className="go";
      btn.onclick=run;row.append(btn);
    });
  }
  function stop() {steps=[];lead=[];auto=false;turnTo=null;target=-1;}
  function positionGuide(){
    robot=walk(visitor,-Math.sin(yaw)*2.6,-Math.cos(yaw)*2.6);
    if(distance(visitor,robot)<1) robot=walk(visitor,Math.cos(yaw)*2, -Math.sin(yaw)*2);
    characters[0].until=time+2;
  }
  function jump(index:number){
    stop();
    const d=destinations[index];
    visitor=d.p;yaw=d.angle;pitch=-.04;
    positionGuide();
    if(index===0) welcome();else describe(index);
  }
  function exhibit(index:number) {
    const item=collection[index];
    show(item.category,item.title,item.summary+"  ·  "+item.technologies.join(" / "),["Ask ARIA",ask]);
  }
  function describe(index:number) {
    const next=order[order.indexOf(index)+1];
    const forward:Action=next===undefined?["Return to lobby",()=>guide(0)]:["Next stop",()=>guide(next)];
    const room=index-2;
    const first=room<4?room*2:7+(room-4)*2;
    const items=collection.slice(first,first+(room===3?1:2));
    const body=index===0?"Welcome back. Both cats live here by the grand staircase.":index===1?
      "You’re upstairs. The four galleries here showcase eight experiments. The stairs behind the railing lead back to the lobby.":
      "This room features "+items.map(i=>i.title).join(" and ")+". Tap a frame to explore the work.";
    show("ARIA  /  "+(index===1 || index>=6?"Upper floor":"Ground floor"),destinations[index].name,body,forward,
      ...(room>=0?items.map((_,i):Action=>["View "+(i+1),()=>exhibit(first+i)]):[]));
  }
  function guide(index:number) {
    stop();
    const dest=destinations[index];
    steps=route(visitor,dest.p);
    if(!steps.length) {show("ARIA","Let’s regroup","Use direct travel to reach this room.",["Go there",()=>jump(index)]);return;}
    target=index;auto=true;lead=steps.slice();
    robot=advance(visitor,lead,2.4);
    if(steps.length && distance(visitor,steps[0])>.1) yaw=heading(visitor,steps[0]);
    show("ARIA  /  Guided walk","To "+dest.name,
      Math.abs(dest.p.y-visitor.y)>4?"Follow me along the stairway. Move manually at any point to take over.":"I’ll lead the way. You can take over with the joystick or keyboard.",
      ["Stop",()=>{stop();close();}],["Skip walk",()=>jump(index)]);
  }
  function welcome(){
    show("ARIA  /  Museum guide","Welcome to Hyderabad","Explore seven projects downstairs and eight experiments upstairs. Tap me for directions or say hello to the cats.",
      ["Start tour",()=>guide(2)],["Walk upstairs",()=>guide(1)],["Explore",close]);
  }
  function ask(){
    stop();positionGuide();
    const upstairs=visitor.y>6;
    const wing=Math.abs(visitor.x)>16;
    const room=(upstairs?4:0)+(visitor.x>0?2:0)+(visitor.z<-24?1:0);
    show("ARIA  /  Your guide",wing?rooms[room]:onStairs(visitor)?"Grand staircase":upstairs?"Upper floor":"Ground floor",
      wing?"Choose a display or let me lead you to another gallery.":"I can take you through the galleries, lead you across the stairs or bring you back to the cats.",
      ["Projects",()=>guide(2)],["Experiments",()=>guide(6)],[upstairs?"Downstairs":"Upstairs",()=>guide(upstairs?0:1)],["Lobby",()=>guide(0)]);
  }
  function pet(i:number) {
    stop();
    const c=characters[i+1];c.until=time+2.5;petIndex=i;
    show("LOBBY  /  Museum cats",i?"The tuxedo cat":"The ginger cat","A little hop, a head tilt and a wagging tail.",
      ["Pet again",()=>pet(i)],["Other cat",()=>visitPet(1-i)]);
  }
  function visitPet(i:number) {
    stop();visitor=point(pets[i].x,-8.8);yaw=0;pitch=-.38;robot=point(0,-12);pet(i);
  }
  function help(){
    show("VISITOR GUIDE","Getting around","Drag to look. Tap the floor to walk or use WASD and arrow keys. Shift runs. Use the joystick on touch screens. Tap an exhibit, ARIA or a cat, or aim the centre dot and press E. Go to… skips the stairs.",["Back to lobby",()=>jump(0)]);
  }
  destinations.forEach((d,i)=>select.add(new Option(d.name,String(i))));
  select.onchange=()=>{if(select.value!=="")jump(Number(select.value));select.value="";select.blur();};
  el("#aria").onclick=ask;el("#cats").onclick=()=>visitPet(petIndex);el("#help").onclick=help;
  welcome();

  function interact(x:number,y:number) {
    ray.setFromCamera(new T.Vector2(x,y),camera);
    const hit=ray.intersectObjects(scene.children,true)[0];
    if(!hit) return;
    const {actor,work}=hit.object.userData;
    if(actor===0) return ask();
    if(actor>0) return pet(actor-1);
    if(work!==undefined) {stop();exhibit(work);return;}
    const p=hit.point;
    const dest=point(p.x/span,p.z/span,p.y>6);
    if(Math.abs(dest.y-p.y)>.35) return;
    stop();close();
    steps=route(visitor,dest);
  }
  let drag:{x:number;y:number;startX:number;startY:number}|null=null;
  rendererCanvas.onpointerdown=e=>{
    rendererCanvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY};
  };
  rendererCanvas.onpointermove=e=>{
    if(!drag)return;
    yaw-=(e.clientX-drag.x)*.005;
    pitch=T.MathUtils.clamp(pitch-(e.clientY-drag.y)*.004,-1.28,1.16);
    drag.x=e.clientX;drag.y=e.clientY;turnTo=null;
  };
  rendererCanvas.onpointerup=e=>{
    if(drag && Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<6)
      interact(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);
    drag=null;
  };
  rendererCanvas.onpointercancel=()=>{drag=null;};
  const pad=el(".pad"),knob=el(".pad i");
  function joystick(e:PointerEvent) {
    const r=pad.getBoundingClientRect();
    const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
    const k=Math.max(32,Math.hypot(x,y));joyX=x/k;joyY=-y/k;
    knob.style.transform="translate("+joyX*31+"px,"+(-joyY*31)+"px)";
  }
  pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);joystick(e);};
  pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))joystick(e);};
  function release(){joyX=joyY=0;knob.style.transform="";keys.clear();drag=null;}
  pad.onlostpointercapture=release;
  window.addEventListener("blur",release,opts);
  window.addEventListener("keydown",e=>{
    if(e.target===select || e.metaKey || e.ctrlKey || e.altKey)return;
    if(e.code==="Escape"){stop();close();}
    if(e.code==="KeyE" && !e.repeat)interact(0,0);
    if(e.code.startsWith("Arrow")) e.preventDefault();
    keys.add(e.code);
  },opts);
  window.addEventListener("keyup",e=>keys.delete(e.code),opts);
  const key=(k:string)=>Number(keys.has(k));
  let last=performance.now(),frame=0;
  function tick(now:number) {
    const dt=Math.min(.05,(now-last)/1000);last=now;time+=dt;
    const forward=joyY+key("KeyW")-key("KeyS")+key("ArrowUp")-key("ArrowDown");
    const right=joyX+key("KeyD")-key("KeyA");
    const turn=key("ArrowLeft")-key("ArrowRight");
    if(forward||right||turn) {
      stop();close();yaw+=turn*dt*2;
      const speed=(key("ShiftLeft")||key("ShiftRight")?10:5)*dt/span/Math.max(1,Math.hypot(forward,right));
      visitor=walk(visitor,speed*(right*Math.cos(yaw)-forward*Math.sin(yaw)),speed*(-forward*Math.cos(yaw)-right*Math.sin(yaw)));
    } else if(steps.length) {
      const step=dt*4.4;
      if(auto && !drag && distance(visitor,steps[0])>.1) {
        turnTo=heading(visitor,steps[0]);
        pitch=T.MathUtils.damp(pitch,onStairs(visitor)?(steps[0].z<visitor.z?.21:-.37):-.06,5,dt);
      }
      visitor=advance(visitor,steps,step);
      if(auto)robot=advance(robot,lead,step);
      if(!steps.length && auto) {
        const index=target;stop();turnTo=destinations[index].angle;pitch=.07;
        robot=walk(visitor,1.8*Math.cos(turnTo)-2*Math.sin(turnTo),-1.8*Math.sin(turnTo)-2*Math.cos(turnTo));
        describe(index);
      }
    }
    if(turnTo!==null) yaw+=Math.atan2(Math.sin(turnTo-yaw),Math.cos(turnTo-yaw))*(1-Math.exp(-dt*7));
    camera.position.set(visitor.x*span,visitor.y+1.83,visitor.z*span);
    camera.rotation.set(pitch,yaw,0,"YXZ");
    const label=onStairs(visitor)?"Grand staircase":visitor.y===UPPER?"Upper floor":"Ground floor";
    if(el("#location").textContent!==label)el("#location").textContent=label;
    characters.forEach(({mesh,rig,shadow,until},i)=>{
      const p=i?{...pets[i-1],y:BASE}:robot;
      mesh.position.set(p.x*span,p.y+.04,p.z*span);
      shadow.position.copy(mesh.position);
      if(!i)mesh.rotation.y=lead.length?heading(lead[0],robot):heading(visitor,robot);
      animateRig(rig,mesh,camera,time,time<until,lead.length?"Walking":"Wave");
    });
    renderer.render(scene,camera);
    frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
  return ()=>{
    controller.abort();cancelAnimationFrame(frame);
    scene.traverse(obj=>{
      if(obj instanceof T.Mesh) {
        obj.geometry.dispose();obj.material.map?.dispose();obj.material.dispose();
        if(obj instanceof T.InstancedMesh)obj.dispose();
      }
    });
    renderer.dispose();root.replaceChildren();
  };
}
