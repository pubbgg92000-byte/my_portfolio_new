// World coordinates in metres. Architectural parts are batched by primitive.
export const LEVEL = 9;
export const BASE = 1.5;
export const UPPER = BASE + LEVEL;
export const STAIR = { foot: -14, head: -32, half: 4, count: 45 };
export const floors = [BASE, UPPER];
export const colonnade = [-30,-24,-18,-12,-6,6,12,18,24,30];
export const corridorPosts = [-11,-20,-27,-37];
export const wingWalls = [
  // centre x, z, width, depth. Two wing entrances and a connecting doorway.
  [16,-9, .55,6], [16,-24,.55,12], [16,-39,.55,6],
  [18.5,-24,5,.55], [28.5,-24,7,.55],
];

export type Part = {
  shape: "box" | "column" | "dome" | "gable";
  center: [number, number, number];
  size: [number, number, number];
  color: string;
  tilt: number;
};

const ivory = "#fff9eb", stone = "#e4d8c2", brass = "#bb8945", green = "#194b48";
const shadow = "#b6ac98", glass = "#315e67";
export const parts: Part[] = [];
function block(x:number,y:number,z:number,w:number,h:number,d:number,color=ivory,shape:Part["shape"]="box",tilt=0) {
  parts.push({ shape, center:[x,y,z], size:[w,h,d], color, tilt });
}

function pillar(x:number,y:number,z:number,h:number,r:number) {
  block(x,y+h/2,z,2*r,h-.8,2*r,ivory,"column");
  for (const edge of [y,y+h]) {
    const sign = edge===y ? 1 : -1;
    block(x,edge+sign*.18,z,r*2.9,.36,r*2.9,stone);
    block(x,edge+sign*.46,z,r*2.6,.24,r*2.6,ivory,"column");
    block(x,edge+sign*.63,z,r*2.12,.10,r*2.12,brass,"column");
  }
}

// Plinth, approach and external envelope.
block(0,.75,-22,72,1.5,48,stone);
for(let i=0;i<9;i++) block(0,(9-i)/12,2+(i+.5)*3.3/9,30,(9-i)/6,3.3/9,ivory);
block(0,10.5,-41.7,64,18,.6);
block(0,14.25,-6,7,10.5,.5);
for(const side of [-1,1]) {
  block(side*31.7,10.5,-24,.6,18,36);
  block(side*17.75,10.5,-6,28.5,18,.5);
  // Windows and projecting surrounds on both storeys.
  for(const y of floors) for(const x of [9,15,21,27]) {
    block(side*x,y+4.3,-5.68,3.85,6.3,.24,stone);
    block(side*x,y+4.3,-5.50,3.3,5.8,.15,glass);
    block(side*x,y+4.3,-5.39,.11,5.8,.1);
    for(const h of [2.9,4.4,5.95]) block(side*x,y+h,-5.38,3.3,.1,.09);
    for(const h of [1.2,7.45]) block(side*x,y+h,-5.53,4.3,.25,.64);
  }
}
for(const x of colonnade) pillar(x,BASE,-1.4,18,.8);
block(0,10.5,-5.48,64,.54,.85,stone);
block(0,19.85,-22,68,.7,44,stone);
block(0,20.8,-22,68,1.2,44);
block(0,21.5,-22,69,.25,45,brass);
block(0,21.9,-22,70,.55,46);
block(0,20.75,.1,29,1.65,.45,green);
block(0,22.15,-2,30,5.2,6,ivory,"gable");
block(0,22.45,1.04,25,4,.09,stone,"gable");
block(0,22.7,1.1,21,3.3,.09,ivory,"gable");
block(0,23,-22,21,2,21,ivory,"column");
block(0,24,-22,22,.4,22,brass,"column");
block(0,24,-22,21,7.5,21,green,"dome");
block(0,32,-22,.42,2.6,.42,brass,"column");
block(0,33.2,-22,1,.8,1,brass,"dome");

// Four rooms on each level, plus two through corridors and a central stair hall.
for(const y of floors) {
  for(const side of [-1,1]) {
    for(const [x,z,w,d] of wingWalls) {
      block(side*x,y+4.5,z,w,9,d);
      block(side*x,y+.25,z,w+.12,.5,d+.12,shadow);
    }
    for(const z of [-15,-33]) {
      block(side*16,y+7.25,z,.55,3.5,6);
      block(side*16,y+5.55,z,.83,.2,6.5,brass);
      for(const edge of [-3,3]) block(side*16,y+2.75,z+edge,.8,5.5,.28,stone);
    }
    block(side*23,y+7.25,-24,4,3.5,.55);
    for(const z of corridorPosts) pillar(side*12,y,z,9,.53);
    block(side*12,y+8.25,-24,1.45,.7,36,stone);
    for(const x of [6,14,23]) {
      block(side*x,y+8.51,-24,.36,.1,34,"#ffe2a6");
      block(side*x,y+.065,-24,.08,.03,34,brass);
    }
    // Structural slabs surround an open stairwell.
    if (y===BASE) block(side*18,UPPER-.25,-24,28,.5,36,"#eadfcd");
  }
}
// Upper landings and balustrades. Only the rear landing opens onto the stairs.
block(0,UPPER-.25,-37,8,.5,10,stone);
block(0,UPPER-.25,-10,8,.5,8,stone);
for(const x of [-4,4]) {
  for(let i=0;i<=18;i++) block(x,UPPER+.63,-14-i,.1,1.26,.1,green);
  block(x,UPPER+1.25,-23,.19,.16,18.2,brass);
  block(x,UPPER+.08,-23,.22,.16,18,green);
  block(x*.94,BASE+5.62,-23,.18,.16,Math.hypot(9,18),brass,"box",Math.atan(.5));
}
for(let x=-4;x<=4;x++) block(x,UPPER+.63,-14,.1,1.26,.1,green);
block(0,UPPER+1.25,-14,8.2,.16,.19,brass);
const tread = (STAIR.foot-STAIR.head)/STAIR.count;
for(let i=0;i<STAIR.count;i++) {
  const h=LEVEL*(i+1)/STAIR.count, z=STAIR.foot-(i+.5)*tread;
  block(0,BASE+h/2,z,8,h,tread,ivory);
  block(0,BASE+h+.012,z,4,.024,tread,"#984433");
  block(0,BASE+h,z+tread/2,4,.036,.045,brass);
  if(i%3===0) for(const x of [-3.76,3.76]) block(x,BASE+h+.5,z,.09,1.06,.09,green);
}

// For walking, only crossing the open end of the staircase changes storey.
export function museumHeight(x:number,z:number,previous:number) {
  if (Math.abs(x)<STAIR.half && z<=STAIR.foot && z>=STAIR.head)
    return BASE + (STAIR.foot-z)*LEVEL/(STAIR.foot-STAIR.head);
  return previous > BASE+LEVEL/2 ? UPPER : BASE;
}

// Recessed upper transom, cornice and parapet.
block(0,13.6,-5.68,6,7,.25,green);
for(let i=-2;i<=2;i++) block(i,13.6,-5.51,.09,7,.12,brass);
for(const h of [10.2,13.6,17]) block(0,h,-5.51,6,.11,.13,brass);
for(const side of [-1,1]) {
  block(side*24,23,-1,18,.28,.48);
  for(let i=0;i<=18;i++) block(side*(15+i),22.57,-1,.27,1,.27,ivory,"column");
  for(const x of [15,24,33]) {
    block(side*x,22.85,-1,1.15,1.5,1.15,ivory);
    block(side*x,23.65,-1,1.4,.24,1.4,stone);
    block(side*x,23.77,-1,1.12,.85,1.12,brass,"dome");
  }
  for(const z of [-11,-17,-23,-29,-35]) for(const y of floors) {
    block(side*32.05,y+4.4,z,.22,6.6,3.8,stone);
    block(side*32.19,y+4.4,z,.11,6,3.25,glass);
    block(side*32.28,y+4.4,z,.11,6,.12);
    block(side*32.28,y+4.4,z,.11,.12,3.25);
  }
}
