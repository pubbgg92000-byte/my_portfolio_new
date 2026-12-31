import { RING, ringDistance } from "./layout";

type Point = { x: number; z: number };
type Pose = Point & { heading: number };
type Traffic = Pose & { v: number; v0: number; pass?: Pass };
type Path = { x: number[]; z: number[]; limit: number[]; n: number; hd?: number[]; cv?: number[] };
type Pass = { start: number; merge: number; end: number };
export type Passing = { pass?: Pass; checkedAt?: number };

export function passSignal(state: Passing, at: number) {
  const p = state.pass;
  return !p || at >= p.end ? 0 : at < p.start + 28 ? 1 : at >= p.merge - 8 ? -1 : 0;
}

// Only edit a private trip's metre samples. Steering, braking, and the map
// all follow the same curve. Keep the original longitudinal station numbers.
export function passing(state: Passing, path: Path, at: number, self: Pose,
  speed: number, cruise: number, cars: readonly Traffic[], lines: readonly (number | {s:number})[],
  obstacles: readonly Point[] = []) {
  if (state.pass && at >= state.pass.end) state.pass = undefined;
  if (state.pass || state.checkedAt === at || speed < 7 || path.limit[at] < 13) return;
  state.checkedAt = at;
  const s = Math.sin(self.heading), c = Math.cos(self.heading);
  let gap = 29, lead: Traffic | undefined;
  for (const car of cars) {
    if (car === self) continue;
    const x = car.x-self.x, z = car.z-self.z, d = x*s+z*c;
    if (d > 0 && d < gap && Math.abs(x*c-z*s) < 1.5) { gap = d; lead = car; }
  }
  if (!lead || gap < 12 || lead.pass || lead.v < 4 || lead.v0 > cruise - 1 ||
      Math.cos(lead.heading-self.heading) < .99 || speed-lead.v > 5) return;
  const merge = Math.max(52, Math.ceil((gap+7)*16/(16-Math.max(lead.v,lead.v0))) + 34);
  const end = merge+22;
  if (end > 180 || at+end+10 >= path.n || lines.some(l => {
    const d = (typeof l === "number" ? l : l.s)-at;
    return d > -8 && d < end+15;
  })) return;
  const blocked = (o: Point) => {
    const x = o.x-self.x, z = o.z-self.z, d = x*s+z*c, right = z*s-x*c;
    return d > -24 && d < end+12 && right > (d < 0 ? 1 : -2) && right < 5.4;
  };
  if (cars.some(o => o !== self && o !== lead && blocked(o)) || obstacles.some(blocked)) return;
  // The road bows, so what stands far ahead is looked for along the way itself, in either lane.
  for (let i = at; i <= at+end+12 && i < path.n; i += 2)
    if (obstacles.some(o => Math.hypot(o.x-path.x[i], o.z-path.z[i]) < 5.4)) return;
  for (let i = at; i <= at+end+10; i += 3) {
    const x = path.x[i], z = path.z[i];
    if (path.limit[i] < 13 || (z > 95 && Math.abs(x) < 22) ||
        !(Math.abs(x) < RING.halfWidth-RING.corner+6 || Math.abs(z) < RING.halfDepth-RING.corner+6) ||
        Math.abs(Math.abs(ringDistance(x,z))-5.75) > .45 ||
        Math.abs(ringDistance(x-3*c,z+3*s)) > 3.25) return;
  }
  state.pass = {start: at, merge: at+merge, end: at+end};
  for (let k = 7; k < end; k++) {
    const t = Math.min(1,(k-6)/22,(end-k)/22), shift = 3*t*t*(3-2*t);
    path.x[at+k] -= c*shift;
    path.z[at+k] += s*shift;
  }
  const {hd,cv,x,z} = path;
  if (hd && cv) {
    for (let i = at+4; i <= at+end+2; i++) hd[i] = Math.atan2(x[i+3]-x[i-3],z[i+3]-z[i-3]);
    for (let i = at+5; i <= at+end+4; i++) cv[i] = Math.sin(hd[i+2]-hd[i-2])/4;
  }
}
