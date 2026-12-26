import { expect, test } from "@playwright/test";
import { passing, passSignal, type Passing } from "../components/world/beauty-passing";
import { outsideCar, trackTraffic } from "../components/world/beauty-car-clearance";
import { ROADS } from "../components/world/car-route";
import { ringDistance } from "../components/world/layout";

test("ring passing signals both changes, stays on the carriageway and returns to its lane", () => {
  const road = ROADS[0], at = 150;
  const pose = (i: number) => ({ x: road.x[i], z: road.z[i], heading: road.heading[i], v: 9, v0: 9 });
  const lead = pose(at + 18), self = pose(at);
  const path = { x: road.x.slice(), z: road.z.slice(), n: road.n, limit: road.x.map(() => 16) };
  const state: Passing = {};
  passing({}, path, at, self, 11, 12, [lead, {...pose(at-10), x:self.x+3}], []);
  passing({}, path, at, self, 11, 12, [lead], [at+60]);
  expect(path.x).toEqual(road.x);
  passing(state, path, at, self, 11, 12, [lead], []);
  expect(passSignal(state,at)).toBe(1);
  const {merge,end} = state.pass!;
  expect(passSignal(state,merge)).toBe(-1);
  expect(passSignal(state,end)).toBe(0);
  expect(path.x[at+40]-road.x[at+40]).toBeCloseTo(3,1);
  expect(path.x[end]).toBe(road.x[end]);
  for (let i=at; i<=end; i++) expect(ringDistance(path.x[i],path.z[i])).toBeGreaterThan(2.3);
});

test("walkers clear the side and bumper of a live rotated NPC, even as it moves", () => {
  const car = {x:12,z:13,width:2,length:5,heading:Math.PI/2};
  const release = trackTraffic([car]);
  try {
    expect(outsideCar([12,14],.4,0)[1]).toBeCloseTo(14.4);
    car.x += 5;
    expect(outsideCar([19,13],.4,0)[0]).toBeCloseTo(19.9);
    expect(outsideCar([19,13],.4,4)).toEqual([19,13]);
  } finally { release(); }
  expect(outsideCar([19,13],.4,0)).toEqual([19,13]);
});

import { AmbientTraffic } from "../components/world/traffic-sim";

test("ambient drivers complete a pass without touching the other car", () => {
  const cars = Array.from({length:12}, (_,k) => ({
    tag:k, length:4.8, width:1.92, wheelbase:2.9, wheelRadius:.36,
    accel:1.6+k%4*.25, headway:.9+k%3*.2, v0:9+(k*5%4)*1.2,
  }));
  const sim = new AmbientTraffic({cars,seed:11});
  let passed = false;
  for (let i=0; i<6000; i++) {
    sim.update(1/60);
    for (const car of sim.cars) if (car.pass) {
      for (const other of sim.cars) if (car !== other && Math.hypot(car.x-other.x,car.z-other.z)<6) {
        const dx = car.x-other.x, dz = car.z-other.z;
        const side = Math.abs(dx*Math.cos(car.heading)-dz*Math.sin(car.heading));
        expect(side > 2 || Math.abs(dx*Math.sin(car.heading)+dz*Math.cos(car.heading)) > 4.8).toBeTruthy();
      }
      if (car.s >= car.pass.end-1) passed = true;
    }
  }
  expect(passed).toBeTruthy();
});
