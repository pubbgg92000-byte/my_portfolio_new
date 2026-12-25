import type { Route } from "./car-route";

/** -1 the left indicator, 1 the right one, 0 neither. */
export type Signal = -1 | 0 | 1;
/** Seconds the lamps are lit, and then dark, again and again. */
export const BLINK = .36;

const turnOf = (r: Route, a: number, b: number) => {
  const h = (i: number) => Math.atan2(r.x[i + 1] - r.x[i], r.z[i + 1] - r.z[i]), d = h(b) - h(a);
  return Math.atan2(Math.sin(d), Math.cos(d));
};
/**
 * The side the autopilot signals: a turn at a junction within the next 26 m (tighter than the bends of a road, which nobody
 * signals for). A heading that grows is a turn to the left.
 */
export function routeSignal(route: Route, at: number): Signal {
  const last = Math.min(route.n - 2, at + 26);
  for (let i = Math.max(0, at - 4); i + 8 <= last; i += 2) {
    if (route.back?.[i] || route.back?.[i + 8]) continue;
    const d = turnOf(route, i, i + 8);
    if (Math.abs(d) > .5) return d > 0 ? -1 : 1;
  }
  return 0;
}

/** The lever: set by the driver, and back by itself once the turn is over. */
export function newLever() {
  let side: Signal = 0, turned = 0, clock = 0, lit = false;
  return {
    get side() { return side; }, get lit() { return lit; },
    /** Press for a side: on, or off again if it was on. */
    press(to: -1 | 1) { this.set(side === to ? 0 : to); },
    set(to: Signal) { if (to === side) return; side = to; turned = 0; clock = 0; },
    /** One frame. `yawRate` is the car's turn in radians a second, left above zero. Returns whether the lamps switched. */
    step(dt: number, yawRate: number, own: boolean) {
      if (side && own) {
        turned = Math.max(0, turned - side * yawRate * dt);
        if (turned > .6 && Math.abs(yawRate) < .12) this.set(0);
      }
      clock += dt;
      const now = side !== 0 && clock % (BLINK * 2) < BLINK, changed = now !== lit;
      lit = now;
      return changed;
    },
  };
}
