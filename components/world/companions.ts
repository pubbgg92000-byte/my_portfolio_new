/** Spots of the two cats from SnowDesk: the lawn east of the front steps (7 m clear of the walk to them), and the café square in Maker Street between two tables. */
const GROUNDS_X = 24, GROUNDS_Z = 6, CAFE_X = 90, CAFE_Z = 192;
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
const visor="#091621";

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

/**
 * Every cat placed in the world, as plain data so that a test can check it. Pip and Saffron wait in the entrance hall (pets above)
 * and Saffron is at the market at Christmas. The courtyard cat is a second copy of Saffron's model and stays. Midnight and the kitten
 * come from the owner's SnowDesk app (Tools/ClassicCats, MIT); see public/models/animals/CREDITS.md.
 * `clips` says how the model is animated: "ranges" is one clip cut into Idle, Walk and Paw; "named" is a clip called Walk, with
 * standing still as the model's own base shape.
 */
export type PlacedCat = {
  id: string; name: string; url: string; clips: "ranges" | "named";
  /** Where it lives, and what it says when clicked. */
  home: { x: number; z: number }; where: string; text: string;
  /** Where it is in season (the market at Christmas), or null when it never leaves. */
  festive: "market" | null;
};
export const PLACED: PlacedCat[] = [
  { id: "pip", name: "Pip", url: "/models/people/pip-v3.glb", clips: "ranges", home: pets[0], where: "entrance hall", text: "Purrs. One of Arvind’s own cats.", festive: null },
  { id: "saffron", name: "Saffron", url: "/models/people/saffron-v3.glb", clips: "ranges", home: pets[1], where: "entrance hall", text: "Purrs. One of Arvind’s own cats.", festive: "market" },
  { id: "courtyard", name: "Courtyard cat", url: "/models/people/saffron-v3.glb", clips: "ranges", home: { x: -57.6, z: 144.6 }, where: "Lantern Quarter courtyard", text: "Purrs, and goes back to watching the well.", festive: null },
  { id: "midnight", name: "Midnight", url: "/models/animals/midnight-v1.glb", clips: "named", home: { x: GROUNDS_X, z: GROUNDS_Z }, where: "museum grounds", text: "Purrs. Midnight, one of Arvind’s own cats from his SnowDesk app.", festive: null },
  { id: "kitten", name: "Kitten", url: "/models/animals/kitten-v1.glb", clips: "named", home: { x: CAFE_X, z: CAFE_Z }, where: "Maker Street café", text: "Purrs. A kitten from Arvind’s SnowDesk app.", festive: null },
];
