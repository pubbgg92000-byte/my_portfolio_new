// Rigid shells attached to local joints. Forward is +Z, dimensions in metres.
type Vec = [number, number, number];
export type Rig = {
  bones: {name:string; parent:string; offset:Vec}[];
  shells: {joint:string; offset:Vec; size:Vec; color:string}[];
};
function rig() {
  const data: Rig = { bones:[], shells:[] };
  function bone(name:string,parent:string,x:number,y:number,z:number) {
    data.bones.push({name,parent,offset:[x,y,z]});
    return (color:string,w:number,h:number,d:number,dx=0,dy=0,dz=0) =>
      data.shells.push({joint:name,offset:[dx,dy,dz],size:[w,h,d],color});
  }
  return {data,bone};
}
const pearl="#f1f3ec", carbon="#222d37", visor="#091621", glow="#4fffe4", gold="#d1974f";
export function humanoid() {
  const {data,bone}=rig();
  const hips=bone("hips","",0,.96,0);
  hips(carbon,.39,.25,.26);
  hips(pearl,.34,.19,.22,0,0,.055);
  const spine=bone("spine","hips",0,.1,0);
  for(let i=0;i<4;i++) spine(carbon,.3+i*.014,.12,.25,0,i*.064);
  const chest=bone("chest","spine",0,.24,0);
  chest(pearl,.54,.41,.33,0,.064);
  chest(carbon,.24,.08,.045,0,.1,.153);
  chest(glow,.15,.023,.03,0,.1,.172);
  bone("neck","chest",0,.265,0)(carbon,.15,.21,.15);
  const head=bone("head","neck",0,.17,0);
  head(pearl,.31,.365,.32);
  head(visor,.302,.304,.241,0,-.014,.069);
  head(glow,.208,.019,.041,0,.004,.185);
  for(const s of [-1,1]) {
    head(gold,.041,.12,.12,s*.153);
    const arm=bone("arm"+s,"chest",s*.319,.133,0);
    arm(carbon,.175,.18,.18);
    arm(pearl,.17,.318,.174,0,-.096);
    const elbow=bone("elbow"+s,"arm"+s,0,-.308,0);
    elbow(carbon,.135,.15,.15);
    elbow(pearl,.149,.284,.165,0,-.157);
    const wrist=bone("wrist"+s,"elbow"+s,0,-.302,0);
    wrist(carbon,.09,.1,.093);
    wrist(pearl,.117,.135,.077,0,-.06);
    for(let i=0;i<5;i++) {
      const thumb=i===4;
      const digit=bone("digit"+s+"_"+i,"wrist"+s,thumb?-s*.064:(i-1.5)*.028,thumb?-.065:-.117,thumb?.018:0);
      digit(carbon,.026,thumb?.074:.096,.029,0,-.026);
    }
    const leg=bone("leg"+s,"hips",s*.12,0,0);
    leg(carbon,.175,.18,.18);
    leg(pearl,.203,.423,.227,0,-.21);
    const knee=bone("knee"+s,"leg"+s,0,-.437,0);
    knee(carbon,.157,.175,.185);
    knee(pearl,.16,.398,.19,0,-.206);
    const foot=bone("foot"+s,"knee"+s,0,-.423,0);
    foot(carbon,.133,.14,.14);
    foot(pearl,.174,.135,.303,0,-.015,.048);
    foot(visor,.18,.064,.314,0,-.068,.048);
  }
  return data;
}

export const pets = [
  {coat:"#cf783b",bib:"#fff3dd",x:-2.3,z:-11},
  {coat:"#38404d",bib:"#fff9ee",x:2.3,z:-11},
];

export function cat({coat,bib}:typeof pets[number]) {
  const {data,bone}=rig();
  const body=bone("body","",0,.26,0);
  body(coat,.32,.34,.53);
  body(bib,.214,.29,.2,0,.016,.181);
  const head=bone("head","body",0,.212,.19);
  head(coat,.345,.287,.294);
  for(const s of [-1,1]) {
    head(coat,.111,.206,.096,s*.107,.103);
    head("#f3af98",.06,.12,.036,s*.107,.123,.035);
    head("#b3d481",.072,.071,.047,s*.072,.012,.132);
    head(visor,.029,.057,.026,s*.072,.012,.152);
    head(bib,.096,.089,.081,s*.041,-.05,.131);
    for(const t of [-1,1]) {
      body(coat,.108,.28,.122,s*.088,-.108,t*.138);
      body(bib,.12,.083,.143,s*.088,-.218,t*.138+.018);
    }
  }
  head("#d48578",.045,.032,.03,0,-.024,.17);
  bone("tail","body",0,0,-.208)(coat,.085,.1,.344,0,.042,-.119);
  bone("tip","tail",0,.04,-.246)(bib,.084,.256,.083,0,.099);
  return data;
}
