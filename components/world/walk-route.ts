import { BASE, UPPER, STAIR, wingWalls, corridorPosts, museumHeight } from "./architecture";

export const span = 1.35;
export type Point = {x:number; z:number; y:number};
export const point = (x:number,z:number,upper=false): Point => ({x,z,y:museumHeight(x,z,upper?UPPER:BASE)});
export const onStairs = (p:Point) => p.y>BASE && p.y<UPPER;

// Coordinates stay in plan metres. The walk renderer scales both horizontal axes.
export function clear(p: Point) {
  const x=Math.abs(p.x), z=p.z;
  if(x>30.75 || z> -6.85 || z< -40.75) return false;
  if(Math.abs(x-STAIR.half)<.6 && z>STAIR.head-.5 && z<STAIR.foot+.5) return false;
  if(x<STAIR.half+.5 && ((p.y===BASE && Math.abs(z-STAIR.head)<.6) ||
      (p.y===UPPER && Math.abs(z-STAIR.foot)<.6))) return false;
  if(Math.abs(x-12)<1.2 && corridorPosts.some(v=>Math.abs(z-v)<1.2)) return false;
  return !wingWalls.some(([cx,cz,w,d])=>Math.abs(x-cx)<w/2+.5 && Math.abs(z-cz)<d/2+.5);
}

export function nextPoint(p:Point,x:number,z:number) {
  const q=point(x,z,p.y>(BASE+UPPER)/2);
  return Math.abs(q.y-p.y)<.65 && clear(q) ? q : p;
}

export function walk(p:Point,dx:number,dz:number) {
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.18));
  for(let i=0;i<n;i++) {
    p=nextPoint(p,p.x+dx/n,p.z);
    p=nextPoint(p,p.x,p.z+dz/n);
  }
  return p;
}

export function visiblePath(a:Point,b:Point) {
  const n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.2));
  let p=a;
  for(let i=1;i<=n;i++) {
    const q=nextPoint(p,a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n);
    if(q===p) return false;
    p=q;
  }
  return Math.abs(p.y-b.y)<.05;
}

// The two storeys only share nodes along the sloping stair flight.
export function route(a:Point,b:Point):Point[] {
  if(!clear(b)) return [];
  if(visiblePath(a,b)) return [b];
  const key=(p:Point)=>p.x+64*p.z+(p.y>6?4096:0);
  type Node = Point & {prev?:Node};
  const queue:Node[]=[];
  const seen=new Set<number>();
  function add(p:Point,prev?:Node) {
    const k=key(p);
    if(!seen.has(k) && clear(p)) {seen.add(k);queue.push({...p,prev});}
  }
  for(const x of [Math.floor(a.x),Math.ceil(a.x)]) for(const z of [Math.floor(a.z),Math.ceil(a.z)]) {
    const p=point(x,z,a.y>6);
    if(visiblePath(a,p)) add(p);
  }
  for(let i=0;i<queue.length;i++) {
    const p=queue[i];
    if(Math.hypot(p.x-b.x,p.z-b.z)<1.6 && visiblePath(p,b)) {
      const path:Point[]=[b];
      for(let current:Node|undefined=p;current;current=current.prev) path.unshift(current);
      const result:Point[]=[];
      let start=a;
      while(path.length) {
        let j=path.length-1;
        while(j>0 && !visiblePath(start,path[j])) j--;
        start=path[j];
        result.push(start);
        path.splice(0,j+1);
      }
      return result;
    }
    for(const [dx,dz] of [[0,-1],[0,1],[-1,0],[1,0]]) {
      const q=nextPoint(p,p.x+dx,p.z+dz);
      if(q!==p && !seen.has(key(q)) && visiblePath(p,q)) add(q,p);
    }
  }
  return [];
}
