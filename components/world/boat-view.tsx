"use client";

// The visitor's motorboat: an open wooden boat in one draw, and its wake in a second one while it moves. afloat.ts moves it.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { type BufferGeometry, Color, Float32BufferAttribute, type Group, type Mesh, MeshBasicMaterial, MeshStandardMaterial, TorusGeometry, BufferGeometry as Geometry } from "three";
import { boat, MOORING, moor } from "./afloat";
import { boxAt, cylAt, merge, painted } from "./env-geom";
import { SEA_LEVEL } from "./layout";
import { playerState } from "./player-state";
import { useDispose } from "./use-dispose";

const WHITE = "#f4efe4", TEAL = "#1f5a4d", WOOD = "#9c6236", LIGHT = "#c08a52", DARK = "#23302f", GOLD = "#d9b46a", CREAM = "#ead9b8";

/** Triangles as they come, each corner with its own colour. */
function sheet(quads: [number[], number[], number[], number[], string][]): BufferGeometry {
  const pos: number[] = [], col: number[] = [], c = new Color();
  for (const [a, b, d, e, colour] of quads) { c.set(colour); for (const p of [a, b, d, a, d, e]) { pos.push(...p); col.push(c.r, c.g, c.b); } }
  const g = new Geometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setAttribute("uv", new Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2)); g.computeVertexNormals();
  return g;
}
/** The boat, bow to +z, its waterline at y 0. */
export function buildMotorboat(): BufferGeometry {
  const N = 14, half = 2.6;
  // For each station from stern to bow: half beam at the rail, height of the rail, depth of the keel.
  const at = (i: number) => { const t = i / N, z = -half + t * half * 2; return { z: z + (t > .9 ? (t - .9) * 1.4 : 0), w: .95 * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - .42) / .58) ** 2.3)) * (.9 + .1 * Math.min(1, t * 4)) + .015, top: .56 + .26 * t * t, keel: -.42 + .4 * Math.max(0, (t - .6) / .4) ** 2 }; };
  const quads: Parameters<typeof sheet>[0] = [];
  for (let i = 0; i < N; i++) {
    const a = at(i), b = at(i + 1);
    for (const s of [-1, 1]) {
      const q = (p: [number, number, number][], colour: string) => { const [k, l, m, n] = p.map(([x, y, z]) => [x * s, y, z]); quads.push(s > 0 ? [k, l, m, n, colour] : [n, m, l, k, colour]); };
      const ring = (v: typeof a) => [[0, v.keel], [v.w * .72, v.keel * .45], [v.w * .93, .1], [v.w * .97, v.top - .16], [v.w, v.top]] as const;
      const p = ring(a), r = ring(b), colours = [TEAL, TEAL, WHITE, WOOD];
      for (let k = 0; k < 4; k++) q([[p[k][0], p[k][1], a.z], [p[k + 1][0], p[k + 1][1], a.z], [r[k + 1][0], r[k + 1][1], b.z], [r[k][0], r[k][1], b.z]].reverse() as [number, number, number][], colours[k]);
      // Rail, inner side, floor; the bow has a deck from the windscreen on.
      const iw = Math.max(0, a.w - .09), jw = Math.max(0, b.w - .09);
      q([[iw, a.top + .02, a.z], [jw, b.top + .02, b.z], [b.w + .02, b.top + .02, b.z], [a.w + .02, a.top + .02, a.z]], LIGHT);
      if (a.z > .72) q([[0, a.top + .05, a.z], [0, b.top + .05, b.z], [jw, b.top, b.z], [iw, a.top, a.z]], i % 2 ? WOOD : LIGHT);
      else { q([[iw * .9, .2, a.z], [jw * .9, .2, b.z], [jw, b.top + .02, b.z], [iw, a.top + .02, a.z]], CREAM); q([[0, .2, a.z], [0, .2, b.z], [jw * .9, .2, b.z], [iw * .9, .2, a.z]], LIGHT); }
    }
  }
  const s = at(0), parts = [sheet(quads)];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, colour: string) => parts.push(painted(boxAt(w, h, d, x, y, z).toNonIndexed(), colour));
  box(s.w * 1.9, s.top + .3, .08, 0, (s.top - .3) / 2, s.z + .03, WOOD); // transom
  box(1.62, .04, .06, 0, .4, .74, WOOD); box(1.66, .42, .05, 0, .42, .76, WOOD); // bulkhead under the deck
  box(1.5, .1, .46, 0, .66, -.42, CREAM); box(1.5, .36, .4, 0, .42, -.42, WOOD); box(1.5, .42, .09, 0, .9, -.68, CREAM); // the bench and its back
  box(1.5, .1, .5, 0, .62, -1.75, CREAM); box(1.5, .32, .46, 0, .4, -1.75, WOOD);
  for (const x of [-.78, 0, .78]) parts.push(painted(boxAt(.035, .4, .035, 0, 0, 0).rotateX(-.45).translate(x, .86, .78).toNonIndexed(), GOLD)); // windscreen frame
  parts.push(painted(boxAt(1.6, .035, .035, 0, 1.04, .69).toNonIndexed(), GOLD));
  parts.push(painted(new TorusGeometry(.17, .02, 6, 18).rotateX(-.5).translate(0, .88, .36).toNonIndexed(), DARK), painted(boxAt(.04, .04, .42, 0, 0, 0).rotateX(.5).translate(0, .78, .55).toNonIndexed(), DARK));
  box(.34, .42, .4, 0, .78, s.z - .16, DARK); box(.36, .06, .42, 0, 1.01, s.z - .16, GOLD); box(.14, .9, .2, 0, .2, s.z - .16, DARK); // outboard motor
  for (const x of [-.7, .7]) parts.push(painted(cylAt(.03, .045, .12, x, .78, 1.2, 8).toNonIndexed(), GOLD));
  return merge(parts);
}
/** Foam: two bands that open behind the stern, and the churned water between them. */
function buildWake() {
  const pos: number[] = [], col: number[] = [], rows = 10;
  for (let i = 0; i < rows; i++) for (const [x0, x1, g0, g1, f] of [[-1, -.55, .25, .95, 1], [-.55, .55, .5, .5, .55], [.55, 1, .95, .25, 1]] as const) {
    const at = (k: number, x: number) => { const t = k / rows; return [x * (.75 + t * 2.7), 0, -2.3 - t * 15]; }, fade = (k: number, v: number) => v * f * (1 - k / rows) ** 1.5;
    const a = at(i, x0), b = at(i, x1), c = at(i + 1, x1), d = at(i + 1, x0);
    for (const [p, v] of [[a, fade(i, g0)], [b, fade(i, g1)], [c, fade(i + 1, g1)], [a, fade(i, g0)], [c, fade(i + 1, g1)], [d, fade(i + 1, g0)]] as const) { pos.push(...p); col.push(1, 1, 1, v); }
  }
  const g = new Geometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("color", new Float32BufferAttribute(col, 4));
  return g;
}

/** How the boat rides just now: the driver sits on the same waves. */
export const ride = { y: SEA_LEVEL, pitch: 0, roll: 0 };
export function BoatView() {
  const root = useRef<Group>(null), hull = useRef<Group>(null), wake = useRef<Mesh>(null);
  const kit = useMemo(() => ({
    body: buildMotorboat(), foam: buildWake(),
    paint: new MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .08, side: 2 }),
    white: new MeshBasicMaterial({ color: "#f3fbff", vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: 2 }),
  }), []);
  useDispose(() => Object.values(kit).forEach((x) => x.dispose()), [kit]);
  useFrame(({ clock, camera }, delta) => {
    const g = root.current, h = hull.current;
    if (!g || !h) return;
    // Left somewhere and out of sight, it lies at the pier again.
    if (!boat.aboard && (boat.x !== MOORING.x || boat.z !== MOORING.z) && Math.hypot(playerState.x - boat.x, playerState.z - boat.z) > 170 && Math.hypot(playerState.x - MOORING.x, playerState.z - MOORING.z) > 60) moor(boat);
    g.visible = Math.hypot(camera.position.x - boat.x, camera.position.z - boat.z) < 190;
    const t = clock.elapsedTime, k = Math.min(1, delta * 4), plane = Math.min(1, boat.speed / 11);
    ride.y = SEA_LEVEL + .05 + Math.sin(t * 1.1) * .035 + Math.sin(t * 1.9) * .02 + plane * .1;
    ride.pitch += (-plane * .075 + Math.sin(t * 1.3) * .012 - ride.pitch) * k;
    ride.roll += (-boat.yawRate * plane * .22 + Math.sin(t * .9) * .018 - ride.roll) * k;
    g.position.set(boat.x, 0, boat.z); g.rotation.y = boat.heading;
    h.position.y = ride.y; h.rotation.x = ride.pitch; h.rotation.z = ride.roll;
    if (wake.current) { kit.white.opacity = Math.min(.85, Math.max(0, (boat.speed - .8) / 6)); wake.current.visible = kit.white.opacity > .02; wake.current.scale.z = .35 + plane * .75; }
  });
  return (
    <group ref={root} position={[boat.x, 0, boat.z]}>
      <group ref={hull}><mesh geometry={kit.body} material={kit.paint} castShadow receiveShadow /></group>
      <mesh ref={wake} geometry={kit.foam} material={kit.white} position-y={SEA_LEVEL + .07} visible={false} renderOrder={2} />
    </group>
  );
}
