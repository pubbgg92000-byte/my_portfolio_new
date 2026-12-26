type Size = { width: number; length: number };
type Point = { x: number; z: number };
type Pose = Point & { heading: number };
type Footprint = Pose & Size & { y: number; height: number };

// The current car is omitted from the porch fleet's circles to keep it
// from colliding with itself. Only the walking player reads this footprint.
export const currentCar: Footprint = { x: 0, z: 0, heading: 0, width: 0, length: 0, y: 0, height: 0 };

type Vehicle = Pose & Size & { y?: number; height?: number };
let fleet: readonly Vehicle[] = [];
export function trackTraffic(cars: readonly Vehicle[]) {
  fleet = cars;
  return () => { if (fleet === cars) fleet = []; };
}

export function outsideCar(point: [number, number], radius: number, floor: number, car = currentCar) {
  let result = clear(point, radius, floor, car);
  for (const npc of fleet) result = clear(result, radius, floor, npc);
  return result;
}

/** Whether a camera at this height would be in the parked car or against it. */
export function inParkedCar(x: number, y: number, z: number, radius: number, car = currentCar) {
  const [cx, cz] = clear([x, z], radius, y - radius, car);
  return cx !== x || cz !== z;
}

function clear(point: [number, number], radius: number, floor: number, car: Vehicle): [number, number] {
  const dx = point[0] - car.x, dz = point[1] - car.z;
  if (!car.width || dx*dx + dz*dz > 25 || floor > (car.y ?? 0) + (car.height ?? 1.7) || floor < (car.y ?? 0) - 1) return point;
  const c = Math.cos(car.heading), s = Math.sin(car.heading);
  const x = dx*c - dz*s, z = dx*s + dz*c;
  const side = car.width/2 + radius - Math.abs(x), end = car.length/2 + radius - Math.abs(z);
  if (side <= 0 || end <= 0) return point;
  const pushX = side < end ? (x < 0 ? -side : side) : 0;
  const pushZ = side < end ? 0 : (z < 0 ? -end : end);
  return [point[0] + pushX*c + pushZ*s, point[1] - pushX*s + pushZ*c];
}

// In car space, pass the nearer bumper before crossing to the driver's
// side. Walk each segment by distance so the corners never cut the hood.
export function doorPath(size: Size, from: [number, number], door: Point) {
  const [x,z] = from, side = size.width/2 + .3, end = size.length/2 + .36;
  const points = [{x,z}];
  if (x * Math.sign(door.x) < side) {
    const bumper = z < 0 ? -end : end;
    if (Math.abs(z) < end && Math.abs(x) >= side) points.push({x, z: bumper});
    points.push({x: door.x, z: bumper});
  }
  points.push(door);
  const legs = points.slice(1).map((to,i) => {
    const start = points[i], dx = to.x-start.x, dz = to.z-start.z;
    return { start, dx, dz, length: Math.hypot(dx,dz), yaw: Math.atan2(dx,dz) };
  });
  const length = legs.reduce((n,leg) => n+leg.length, 0);
  return { length, at(t: number) {
    let d = t*length;
    for (const leg of legs) {
      if (d <= leg.length && leg.length > 0) {
        const u = d/leg.length;
        return { x: leg.start.x + leg.dx*u, z: leg.start.z + leg.dz*u, yaw: leg.yaw };
      }
      d -= leg.length;
    }
    return { x: door.x, z: door.z, yaw: legs[legs.length-1].yaw };
  } };
}
