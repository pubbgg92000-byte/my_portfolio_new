"use client";

// The road up the hill, its car park and signs, and the observatory with its turning dome and telescope.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, type Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry } from "three";
import { merge, painted } from "./env-geom";
import { envState } from "./env-state";
import { wreath } from "./festive";
import { glowing } from "./glow";
import { HILL_BAYS, HILL_ROAD, HILL_ROAD_POSTS, HILL_ROAD_WIDTH, HILL_TURN, SUMMIT } from "./hill-road";
import { hillHeight } from "./hills";
import { Builder } from "./mansion-build";
import { DECK, DECK_LAMPS, DECK_RETURNS, DOME, domeWantsOpen, easeToward, OBSERVATORY, OBSERVATORY_SEATS, ROAD_LAMPS, SCOPE, scopePitch, SIGNS, slitTarget, turnToward } from "./observatory";
import { playerState } from "./player-state";
import { isPhone } from "./quality";
import { canvasTexture } from "./textures";
import { useDispose } from "./use-dispose";

const PLASTER = "#efe7d6", TRIM = "#d3c5a3", WOOD = "#7a5a3c", PLANK = "#9a7a55", IRON = "#2a3230", BRASS = "#cfa046", POST = "#f1efe8", ASPHALT = "#3b3e43", GRAVEL = "#8d8672", PAINT = "#f1efe6";
const Y = SUMMIT.y;

// ---------------------------------------------------------------------------------------------------------------------
// The road

/** The tarmac, shoulders, painted lines and car park in one mesh: flat strips along the centreline, each a little above the last. */
function buildRoad() {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const tint = new Float32Array(3);
  const rgb = (hex: string) => { const c = new MeshBasicMaterial({ color: hex }).color; tint[0] = c.r; tint[1] = c.g; tint[2] = c.b; };
  /** One flat quad, wound so that it faces up whichever way round the corners were given. */
  const quad = (p: [number, number, number][], hex: string) => {
    rgb(hex);
    const base = pos.length / 3;
    for (const [x, y, z] of p) { pos.push(x, y, z); col.push(tint[0], tint[1], tint[2]); }
    const up = (p[1][2] - p[0][2]) * (p[2][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[2][2] - p[0][2]);
    if (up > 0) idx.push(base, base + 1, base + 2, base, base + 2, base + 3); else idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  };
  const n = HILL_ROAD.length, side = new Array<[number, number]>(n);
  for (let i = 0; i < n; i++) {
    const a = HILL_ROAD[Math.max(0, i - 1)], b = HILL_ROAD[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    side[i] = [-(b.z - a.z) / l, (b.x - a.x) / l];
  }
  const strip = (i: number, lo: number, hi: number, lift: number, hex: string) => {
    const a = HILL_ROAD[i], b = HILL_ROAD[i + 1], [ax, az] = side[i], [bx, bz] = side[i + 1];
    quad([[a.x + ax * lo, a.y + lift, a.z + az * lo], [a.x + ax * hi, a.y + lift, a.z + az * hi], [b.x + bx * hi, b.y + lift, b.z + bz * hi], [b.x + bx * lo, b.y + lift, b.z + bz * lo]], hex);
  };
  const half = HILL_ROAD_WIDTH / 2;
  for (let i = 0; i < n - 1; i++) {
    for (const s of [-1, 1]) {
      strip(i, s * half, s * (half + 1.4), .02, GRAVEL);
      strip(i, s * (half - .4), s * (half - .25), .05, PAINT);
    }
    strip(i, -half, half, .03, ASPHALT);
    if (i % 3 !== 2 && i > 1 && i < n - 8) strip(i, -.07, .07, .05, "#e6d9a0");
  }
  // Each bay: its patch of tarmac and three painted sides, open towards the road.
  const rect = (cx: number, cz: number, heading: number, u0: number, u1: number, v0: number, v1: number, lift: number, hex: string) => {
    const s = Math.sin(heading), c = Math.cos(heading), at = (u: number, v: number): [number, number, number] => [cx + s * u + c * v, Y + lift, cz + c * u - s * v];
    quad([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], hex);
  };
  for (const b of HILL_BAYS) {
    const w = b.width / 2, d = b.depth / 2;
    rect(b.x, b.z, b.heading, -d - .5, d + .5, -w - .2, w + .2, .03, ASPHALT);
    for (const v of [-w, w]) rect(b.x, b.z, b.heading, -d, d, v - .05, v + .05, .05, PAINT);
    rect(b.x, b.z, b.heading, d - .1, d, -w, w, .05, PAINT);
  }
  // The turning circle: a disc of tarmac with a painted ring.
  const ring = (r0: number, r1: number, lift: number, hex: string, from = 0) => {
    for (let k = from; k < 28; k++) {
      const a = k / 28 * Math.PI * 2, b = (k + 1) / 28 * Math.PI * 2, at = (r: number, t: number): [number, number, number] => [HILL_TURN.x + Math.sin(t) * r, Y + lift, HILL_TURN.z + Math.cos(t) * r];
      quad([at(r0, a), at(r1, a), at(r1, b), at(r0, b)], hex);
    }
  };
  ring(0, HILL_TURN.radius + .5, .03, ASPHALT);
  for (let k = 0; k < 28; k += 2) {
    const a = k / 28 * Math.PI * 2, b = (k + 1) / 28 * Math.PI * 2, r0 = HILL_TURN.radius - .1, r1 = HILL_TURN.radius;
    const at = (r: number, t: number): [number, number, number] => [HILL_TURN.x + Math.sin(t) * r, Y + .05, HILL_TURN.z + Math.cos(t) * r];
    quad([at(r0, a), at(r1, a), at(r1, b), at(r0, b)], PAINT);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Signs

const SIGN_W = 1024, SIGN_H = 512;
/** One picture holding all three signs (road, car park, door), so they draw together. */
function signAtlas() {
  return canvasTexture({
    width: SIGN_W, height: SIGN_H, background: "#194b48",
    draw: (c) => {
      c.textAlign = "center"; c.textBaseline = "middle";
      // Road sign: green board, a telescope on a tripod, the name and an arrow.
      c.fillStyle = "#17513f"; c.fillRect(0, 0, 512, 256);
      c.strokeStyle = "#fff6dc"; c.lineWidth = 8; c.strokeRect(10, 10, 492, 236);
      c.lineCap = "round"; c.strokeStyle = "#fff6dc"; c.lineWidth = 12;
      c.beginPath(); c.moveTo(90, 190); c.lineTo(130, 130); c.moveTo(170, 190); c.lineTo(130, 130); c.moveTo(130, 190); c.lineTo(130, 130); c.stroke();
      c.lineWidth = 22; c.beginPath(); c.moveTo(100, 138); c.lineTo(196, 80); c.stroke();
      c.lineWidth = 8; c.beginPath(); c.moveTo(212, 60); c.lineTo(226, 44); c.moveTo(232, 80); c.lineTo(252, 70); c.stroke();
      c.fillStyle = "#fff6dc"; c.font = "700 54px system-ui, sans-serif"; c.fillText("Observatory", 345, 110);
      c.font = "500 30px system-ui, sans-serif"; c.fillText("up the hill", 345, 160);
      c.font = "700 44px system-ui, sans-serif"; c.fillText("\u2191", 345, 212);
      // Car park sign: blue, a big P.
      c.fillStyle = "#1c4f8f"; c.fillRect(512, 0, 512, 256);
      c.strokeStyle = "#fff"; c.lineWidth = 8; c.strokeRect(522, 10, 492, 236);
      c.fillStyle = "#fff"; c.font = "800 170px system-ui, sans-serif"; c.fillText("P", 640, 135);
      c.font = "600 40px system-ui, sans-serif"; c.fillText("Observatory", 855, 105);
      c.font = "500 32px system-ui, sans-serif"; c.fillText("car park", 855, 155);
      // Door board: dark wood, hours.
      c.fillStyle = "#4b3524"; c.fillRect(0, 256, 512, 256);
      c.strokeStyle = "#d9b36a"; c.lineWidth = 6; c.strokeRect(10, 266, 492, 236);
      c.fillStyle = "#f4e3b8"; c.font = "700 60px system-ui, sans-serif"; c.fillText("Observatory", 256, 330);
      c.font = "500 32px system-ui, sans-serif"; c.fillText("The dome opens at night.", 256, 396);
      c.fillText("Come in and look up.", 256, 440);
    },
  });
}
const PANELS = { road: [0, 0, 512, 256], park: [512, 0, 512, 256], door: [0, 256, 512, 256] } as const;

/** A board with the picture of one sign on its front and a plain wooden back. Faces (sin f, cos f). */
function signBoard(key: keyof typeof PANELS, width: number, height: number, mid: number) {
  const s = SIGNS[key], [px, py, pw, ph] = PANELS[key], sin = Math.sin(s.facing), cos = Math.cos(s.facing);
  const u0 = px / SIGN_W, u1 = (px + pw) / SIGN_W, v1 = 1 - py / SIGN_H, v0 = 1 - (py + ph) / SIGN_H;
  const at = (r: number, h: number, out: number): [number, number, number] => [s.x + cos * r + sin * out, s.y + mid + h, s.z - sin * r + cos * out];
  const p = [at(-width / 2, -height / 2, .07), at(width / 2, -height / 2, .07), at(width / 2, height / 2, .07), at(-width / 2, height / 2, .07)];
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(p.flat(), 3));
  g.setAttribute("normal", new Float32BufferAttribute([sin, 0, cos, sin, 0, cos, sin, 0, cos, sin, 0, cos], 3));
  g.setAttribute("uv", new Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// The buildings and furniture

/** Everything that stands still: posts, lamps, the drum, deck, railing, benches and the telescope's pier. One geometry per material. */
function buildStatic(festive: boolean) {
  const B = new Builder(), o = OBSERVATORY, R = o.radius;
  // Reflector posts along the valley side of the road and round the turning circle.
  for (const p of HILL_ROAD_POSTS) {
    const y = hillHeight(p.x, p.z);
    B.box("solid", p.x, y + .42, p.z, .11, .84, .11, POST); B.box("solid", p.x, y + .72, p.z, .125, .1, .125, "#d8322a");
  }
  // Lamps: a pole and a glowing head.
  const lamp = (x: number, y: number, z: number, h: number) => { B.column("metal", x, y, z, .05, h, IRON, 6); B.box("lamp", x, y + h + .1, z, .3, .2, .3, "#ffdf9f"); B.box("metal", x, y + h + .24, z, .4, .06, .4, IRON); };
  for (const l of ROAD_LAMPS) lamp(l.x, l.y, l.z, 3.3);
  for (const l of DECK_LAMPS) lamp(l.x, Y + .06, l.z, 2.5);
  // Sign posts.
  for (const [key, w, h, mid] of [["road", 2.4, 1.2, 2.3], ["park", 2.4, 1.2, 2.3], ["door", 1.3, .65, 1.9]] as const) {
    const s = SIGNS[key], sin = Math.sin(s.facing), cos = Math.cos(s.facing);
    for (const k of [-1, 1]) B.box("solid", s.x + cos * k * (w / 2 - .12), s.y + (mid + .6 - h / 2) / 2, s.z - sin * k * (w / 2 - .12), .1, mid + .6 - h / 2, .1, WOOD);
    B.box("solid", s.x - sin * .01, s.y + mid, s.z - cos * .01, Math.abs(cos) * (w + .08) + Math.abs(sin) * .1, h + .08, Math.abs(sin) * (w + .08) + Math.abs(cos) * .1, WOOD);
  }
  // The drum: a wall with a gap for the door, a plinth and a cornice, a frame round the door, and a few portholes.
  const gap = (o.door.width + .24) / R;
  B.geometry("solid", new CylinderGeometry(R, R, o.wallHeight, 40, 1, true, o.door.a + gap / 2, Math.PI * 2 - gap).translate(o.x, Y + o.wallHeight / 2, o.z), PLASTER);
  B.column("solid", o.x, Y, o.z, R + .22, .5, TRIM, 40); B.column("solid", o.x, Y + o.wallHeight - .25, o.z, R + .25, .35, TRIM, 40);
  const dx = Math.sin(o.door.a), dz = Math.cos(o.door.a), rx = Math.cos(o.door.a), rz = -Math.sin(o.door.a);
  for (const k of [-1, 1]) B.box("solid", o.x + dx * R + rx * k * (o.door.width / 2 + .1), Y + o.door.height / 2, o.z + dz * R + rz * k * (o.door.width / 2 + .1), .22, o.door.height, .6, TRIM);
  B.box("solid", o.x + dx * R, Y + o.door.height + .12, o.z + dz * R, o.door.width + .64, .26, .6, TRIM);
  // Round lit windows round the wall.
  for (const a of [-1.2, 1.2, 2.2, -2.2, Math.PI]) {
    B.geometry("lamp", new CylinderGeometry(.34, .34, .12, 14).rotateX(Math.PI / 2).rotateY(a).translate(o.x + Math.sin(a) * (R + .03), Y + 2.3, o.z + Math.cos(a) * (R + .03)), "#ffd995");
    B.geometry("metal", new CylinderGeometry(.42, .42, .1, 14).rotateX(Math.PI / 2).rotateY(a).translate(o.x + Math.sin(a) * (R + .0), Y + 2.3, o.z + Math.cos(a) * (R + .0)), BRASS);
  }
  B.box("lamp", o.x + dx * (R + .25), Y + o.door.height + .75, o.z + dz * (R + .25), .3, .24, .3, "#ffdf9f");
  // Deck: planks, and a railing on all four sides with the way in on the west side.
  const { minX, maxX, minZ, maxZ } = DECK, w = maxX - minX, d = maxZ - minZ;
  B.box("solid", (minX + maxX) / 2, Y, (minZ + maxZ) / 2, w, .12, d, PLANK);
  const rail = (x0: number, z0: number, x1: number, z1: number) => {
    const length = Math.hypot(x1 - x0, z1 - z0), count = Math.max(1, Math.round(length / 1.6));
    for (let i = 0; i <= count; i++) { const t = i / count; B.box("metal", x0 + (x1 - x0) * t, Y + .6, z0 + (z1 - z0) * t, .09, 1.1, .09, IRON); }
    for (const h of [1.1, .6]) B.bar("metal", [x0, Y + h, z0], [x1, Y + h, z1], .06, .06, IRON);
  };
  const gz0 = DECK.gap.z - DECK.gap.width / 2, gz1 = DECK.gap.z + DECK.gap.width / 2;
  rail(minX, minZ, maxX, minZ); rail(minX, maxZ, maxX, maxZ); rail(maxX, minZ, maxX, maxZ); rail(minX, minZ, minX, gz0); rail(minX, gz1, minX, maxZ);
  // The strip behind the drum is closed at both ends.
  for (const { a, b } of DECK_RETURNS) rail(a.x, a.z, b.x, b.z);
  // Benches facing the view.
  for (const s of OBSERVATORY_SEATS) {
    B.box("solid", s.x, s.y - .09, s.z, 1.5, .07, .5, WOOD); B.box("solid", s.x, s.y + .22, s.z - .24, 1.5, .4, .06, WOOD);
    for (const k of [-1, 1]) B.box("metal", s.x + k * .68, s.y - .26, s.z, .06, .36, .44, IRON);
  }
  // The pier the telescope stands on, with its head.
  B.column("solid", o.x, Y + .05, o.z, SCOPE.pier, SCOPE.pivot - .45, "#cfc7b4", 20, SCOPE.pier * .7);
  B.box("metal", o.x, Y + SCOPE.pivot - .3, o.z, .7, .3, .7, IRON);
  // Christmas: warm bulbs along the deck rail.
  if (festive) {
    const bulb = (x: number, z: number, i: number) => B.box("lamp", x, Y + 1.16, z, .1, .1, .1, ["#ffd98a", "#ffe7b0", "#ff9d5c", "#9de6a2"][i % 4]);
    let i = 0;
    const run = (x0: number, z0: number, x1: number, z1: number) => { const c = Math.round(Math.hypot(x1 - x0, z1 - z0) / .5); for (let k = 0; k <= c; k++) bulb(x0 + (x1 - x0) * k / c, z0 + (z1 - z0) * k / c, i++); };
    run(minX, minZ, maxX, minZ); run(minX, maxZ, maxX, maxZ); run(maxX, minZ, maxX, maxZ); run(minX, minZ, minX, gz0); run(minX, gz1, minX, maxZ);
  }
  return B.build();
}

/** The telescope tube, its finder and counterweight, with the pivot at the origin and the nose along +z. */
function buildTube() {
  const L = SCOPE.length, part = (g: BufferGeometry, hex: string) => painted(g, hex);
  const tube = part(new CylinderGeometry(.26, .22, L, 16).rotateX(Math.PI / 2).translate(0, 0, L * .3), "#e8e3d4");
  const rim = part(new CylinderGeometry(.3, .3, .1, 16).rotateX(Math.PI / 2).translate(0, 0, L * .8), BRASS);
  const finder = part(new CylinderGeometry(.06, .05, 1, 8).rotateX(Math.PI / 2).translate(0, .38, L * .1), IRON);
  const weight = part(new SphereGeometry(.26, 10, 8).translate(0, 0, -L * .3), IRON);
  return merge([tube, rim, finder, weight].map((g) => g.toNonIndexed()));
}

/** The dome: half a sphere with a slit in the +z side, and a strip of the same shell that slides over the top to cover it. */
function buildDome(low: boolean) {
  const gap = DOME.slit, R = DOME.radius, seg = low ? 24 : 40, ring = low ? 8 : 14;
  return {
    shell: new SphereGeometry(R, seg, ring, Math.PI / 2 + gap / 2, Math.PI * 2 - gap, 0, Math.PI / 2),
    shutter: new SphereGeometry(R + .09, 8, ring, Math.PI / 2 - gap / 2 - .05, gap + .1, 0, Math.PI / 2),
  };
}

// ---------------------------------------------------------------------------------------------------------------------

/** Where a car park ends the road: this component draws road, signs, lamps and the observatory. Mount it near the hill. */
export function HillRoadAndObservatory({ festive = false }: { festive?: boolean }) {
  const phone = isPhone();
  const road = useMemo(buildRoad, []);
  const parts = useMemo(() => buildStatic(festive), [festive]);
  const tube = useMemo(buildTube, []);
  const dome = useMemo(() => buildDome(phone), [phone]);
  const atlas = useMemo(signAtlas, []);
  const boards = useMemo(() => merge((["road", "park", "door"] as const).map((k) => signBoard(k, k === "door" ? 1.3 : 2.4, k === "door" ? .65 : 1.2, k === "door" ? 1.9 : 2.3))), []);
  const crown = useMemo(() => festive ? merge(wreath(OBSERVATORY.x, Y + OBSERVATORY.door.height + .95, OBSERVATORY.z + OBSERVATORY.radius + .5, .5, phone)) : null, [festive, phone]);
  const mats = useMemo(() => ({
    road: new MeshStandardMaterial({ vertexColors: true, roughness: .92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    solid: new MeshStandardMaterial({ vertexColors: true, roughness: .85, side: DoubleSide }),
    metal: new MeshStandardMaterial({ vertexColors: true, roughness: .45, metalness: .5 }),
    lamp: glowing(new MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
    sign: new MeshBasicMaterial({ map: atlas, toneMapped: false }),
    dome: new MeshStandardMaterial({ color: "#ece7da", roughness: .5, metalness: .2, side: DoubleSide }),
    shutter: new MeshStandardMaterial({ color: "#c9c2b0", roughness: .5, metalness: .3, side: DoubleSide }),
    tube: new MeshStandardMaterial({ vertexColors: true, roughness: .4, metalness: .5 }),
    wreath: new MeshStandardMaterial({ vertexColors: true, roughness: .7 }),
  }), [atlas]);
  useDispose(() => { road.dispose(); boards.dispose(); tube.dispose(); dome.shell.dispose(); dome.shutter.dispose(); crown?.dispose(); atlas.dispose(); }, [road, boards, tube, dome, crown, atlas]);
  useDispose(() => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  useDispose(() => Object.values(parts).forEach((g) => g.dispose()), [parts]);

  const domeRef = useRef<Group>(null), shutterRef = useRef<Mesh>(null), scopeYaw = useRef<Group>(null), scopeTilt = useRef<Group>(null);
  const state = useRef({ open: 0, wants: false, yaw: 0, pitch: .6 });
  // Slow and eased, so it also suits visitors who asked for less motion.
  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, .1), s = state.current, dx = playerState.x - OBSERVATORY.x, dz = playerState.z - OBSERVATORY.z, distance = Math.hypot(dx, dz);
    s.wants = domeWantsOpen(envState.night, distance, s.wants);
    s.open = easeToward(s.open, s.wants ? 1 : 0, .15, dt);
    if (s.open > .02) s.yaw = turnToward(s.yaw, slitTarget(clock.elapsedTime, distance, Math.atan2(dx, dz)), .3, dt);
    s.pitch = easeToward(s.pitch, scopePitch(clock.elapsedTime, distance), .3, dt);
    if (domeRef.current) domeRef.current.rotation.y = s.yaw;
    if (shutterRef.current) shutterRef.current.rotation.x = -s.open * 1.52;
    if (scopeYaw.current) scopeYaw.current.rotation.y = s.yaw;
    if (scopeTilt.current) scopeTilt.current.rotation.x = -s.pitch;
  });

  return <>
    <mesh geometry={road} material={mats.road} receiveShadow />
    {Object.entries(parts).map(([key, g]) => <mesh key={key} geometry={g} material={mats[key as "solid" | "metal" | "lamp"]} matrixAutoUpdate={false} />)}
    <mesh geometry={boards} material={mats.sign} />
    {crown ? <mesh geometry={crown} material={mats.wreath} /> : null}
    <group ref={domeRef} position={[OBSERVATORY.x, Y + OBSERVATORY.wallHeight, OBSERVATORY.z]}>
      <mesh geometry={dome.shell} material={mats.dome} castShadow />
      <mesh ref={shutterRef} geometry={dome.shutter} material={mats.shutter} />
    </group>
    <group ref={scopeYaw} position={[OBSERVATORY.x, Y + SCOPE.pivot, OBSERVATORY.z]}>
      <group ref={scopeTilt}><mesh geometry={tube} material={mats.tube} /></group>
    </group>
  </>;
}
