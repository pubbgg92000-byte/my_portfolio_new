import type { Vector3 } from "three";
import { playerState } from "./player-state";

export type Species = "moose" | "deer" | "rabbit";
export function roaming(kind: Species, p: Vector3) {
  return { kind, p, goal: p.clone(), wait: Math.random() * 3, alarm: 0, social: 0, crowded: false };
}
type Animal = ReturnType<typeof roaming>;
export const herd = new Set<Animal>();

// The rabbits take turns leading. Larger animals keep a looser group.
function choose(a: Animal, companion: Animal | undefined) {
  const { p, goal, alarm } = a;
  let best = -Infinity;
  const together = companion && !alarm && !companion.alarm && Math.random() < .72;
  for (let i = 0; i < 24; i++) {
    const x = p.x + (Math.random() - .5) * 17;
    const z = p.z + (Math.random() - .5) * 8;
    // Convex meadow above the coast road and below the oak at 38.5, 212.9.
    if (x < 15 || x > 56 || z < 214.6 || z > 220 || Math.hypot(x, z) > 222.2) continue;
    if (Math.hypot(x - p.x, z - p.z) < 1.3) continue;
    let score = Math.random() * 2;
    if (alarm) score += Math.hypot(x - playerState.x, z - playerState.z);
    else if (together) {
      const target = companion.goal;
      score -= Math.abs(Math.hypot(target.x - x, target.z - z) - (a.kind === "rabbit" ? 1.6 : 4));
    }
    for (const b of herd) if (b !== a && Math.hypot(x - b.p.x, z - b.p.z) < 2.4) score -= 7;
    if (score > best) { best = score; goal.set(x, p.y, z); }
  }
  a.social = together ? 4 : 0;
  a.wait = alarm ? .35 : .8 + Math.random() * (a.kind === "rabbit" ? 2 : 4);
}

export function wander(a: Animal, dt: number, yaw: number) {
  const { p, kind, goal } = a, rabbit = kind === "rabbit";
  const v = playerState, d = v.fly ? Infinity : Math.hypot(v.x - p.x, v.z - p.z);
  const wasAlert = a.alarm > 0;
  a.alarm = Math.max(0, a.alarm - dt);
  a.social = Math.max(0, a.social - dt);
  if (d < (rabbit ? 2.7 : 4.3)) a.alarm = 2.4;
  let companion: Animal | undefined, crowded = false;
  for (const b of herd) {
    if (a === b) continue;
    const gap = p.distanceTo(b.p);
    if (gap < (rabbit && b.kind === "rabbit" ? .85 : 2.1)) crowded = true;
    if (rabbit === (b.kind === "rabbit")) companion = b;
    if (gap < 5 && b.alarm > 2) a.alarm = Math.max(a.alarm, 1.3);
  }
  if ((!wasAlert && a.alarm) || (crowded && !a.crowded) ||
      (p.distanceToSquared(goal) < .001 && (a.wait -= dt) <= 0)) choose(a, companion);
  a.crowded = crowded;
  const moving = p.distanceToSquared(goal) >= .001;
  const focus = moving ? goal : d < 8 ? v : companion?.p;
  const heading = focus ? Math.atan2(focus.x - p.x, focus.z - p.z) : yaw;
  const turn = Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw));
  const rate = a.alarm ? 1.55 : rabbit && a.social ? 1.25 : 1;
  const speed = (rabbit ? .68 : kind === "moose" ? 1.45 : 1.23) * rate;
  if (moving && Math.abs(turn) < .6) p.lerp(goal, Math.min(1, dt * speed / p.distanceTo(goal)));
  const limit = dt * (rabbit ? 4 : 2.2);
  return { yaw: yaw + Math.max(-limit, Math.min(limit, turn)), moving, rate };
}
