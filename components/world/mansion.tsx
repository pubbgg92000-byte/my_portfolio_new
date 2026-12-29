"use client";

import { useGLTF, useTexture } from "@react-three/drei";
import { type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  BatchedMesh,
  type BufferGeometry, type Group, type InstancedMesh, type MeshBasicMaterial, type MeshPhysicalMaterial, type Material, type Mesh, type PointLight, type Object3D,
  Box3, BoxGeometry, FrontSide, Frustum, PlaneGeometry, Sphere, Matrix4, Quaternion, SRGBColorSpace, Vector3, Euler, Color,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { profile } from "@/content/profile";
import { experiments, projects } from "@/content/projects/projects";
import { ContactShadows } from "./contact-shadow";
import { doorsFacing, OUTER, inView, looksAway, roomsFor, roomsInSight } from "./mansion-sight";
import { ANCHORS, FRAMES, PEDESTALS, PLACED, SHADES, mountSet, roomsFromOutside, ROOF, roomAt, type Frame, type Placed } from "./mansion-derive";
import { objectUrl } from "./mansion-objects";
import { buildExterior, type Face, faceInView, FAR, onAvenue, porchBehind, sideOf, sortByFace } from "./mansion-exterior-geo";
import { GATE, insideHall, PLACES } from "./layout";
import { PAVILION } from "./gate-place";
import { Builder } from "./mansion-build";
import { buildGrounds } from "./gate";
import { Pedestals } from "./mansion-pedestals";
import { buildLabelSheet, labelItemsFor } from "./mansion-labels";
import { roomsDrawn, setMansionState } from "./mansion-state";
import { disposeMansionMaterials, getMansionMaterials, mansionFill } from "./mansion-materials";
import { EntranceDoors } from "./entrance-doors";
import { buildRoomGeometry, type RoomGeo } from "./mansion-room-geo";
import { FLOOR_BASE, PROPS, ROOMS, STOREY, floorY, propUrl, type PropKey } from "./mansion-rooms";
import { Model, toFloat } from "./model";
import { playerState } from "./player-state";
import { LiveScreen, VideoScreen } from "./live-screens";
import { clickToOpen, openWorldPanel } from "./places";
import { WARDROBE } from "./wardrobe";
import { isPhone, QUALITY_EVENT, worldQuality } from "./quality";
import { useWallNotes, type WallNote } from "./guestbook-store";
import { useDispose } from "./use-dispose";
import { cutSquares } from "./squares";
import { inWindowLight } from "./window-beam";
import { WindowLight } from "./window-light";

/** Draw calls and triangles this component tree adds, readable as window.__mansionStats for performance checks. */
const stats = new Map<string, [number, number]>();
if (typeof window !== "undefined") Object.defineProperty(window, "__mansionStats", { configurable: true, get: () => { let c = 0, t = 0; for (const [a, b] of stats.values()) { c += a; t += b; } return { calls: c, tris: t, parts: Object.fromEntries(stats) }; } });
function useStats(key: string, calls: number, tris: number) {
  useEffect(() => { stats.set(key, [calls, tris]); return () => { stats.delete(key); }; }, [key, calls, tris]);
}
const trisOf = (g: BufferGeometry) => (g.index ? g.index.count : g.getAttribute("position").count) / 3;

const SMALL: PropKey[] = ["vase", "brass", "bust", "nightstand", "ottoman", "coffee"];
const roomGeoCache = new Map<string, RoomGeo>();
const geoOf = (id: string) => {
  let g = roomGeoCache.get(id);
  if (!g) { g = buildRoomGeometry(ROOMS.find((r) => r.id === id)!); roomGeoCache.set(id, g); }
  return g;
};
function clearGeoCache() {
  for (const g of roomGeoCache.values()) for (const geo of Object.values(g)) geo.dispose();
  roomGeoCache.clear();
  pieceCache.clear();
}

/** The walls, floors and ceilings of a room in pieces of a few metres, so that those behind the camera can be left out. Kept with the room. */
const pieceCache = new Map<string, BufferGeometry[]>();
function piecesOf(id: string, k: string) {
  const key = `${id}/${k}`;
  let pieces = pieceCache.get(key);
  if (!pieces) pieceCache.set(key, pieces = cutSquares(geoOf(id)[k], 8));
  return pieces;
}
/** Every mounted room in one mesh per material, so any number of rooms costs the same draw calls. Only the pieces in view, of the rooms in sight, are drawn. */
function MergedShell({ ids }: { ids: string[] }) {
  const mats = getMansionMaterials();
  const merged = useMemo(() => {
    const keys = new Set<string>();
    for (const id of ids) for (const k of Object.keys(geoOf(id))) keys.add(k);
    return [...keys].map((k) => {
      const pieces = ids.filter((id) => geoOf(id)[k]).flatMap((id) => piecesOf(id, k).map((g) => ({ id, g })));
      const sum = (of: (g: BufferGeometry) => number) => pieces.reduce((n, { g }) => n + of(g), 0), corners = sum((g) => g.index!.count);
      const mesh = new BatchedMesh(pieces.length, sum((g) => g.attributes.position.count), corners, mats[k] ?? mats.trim);
      for (const { g } of pieces) mesh.addInstance(mesh.addGeometry(g));
      mesh.sortObjects = false; mesh.frustumCulled = false; mesh.renderOrder = k === "glow" ? 3 : 0;
      return { k, mesh, rooms: pieces.map(({ id }) => id), tris: corners / 3 };
    });
  }, [ids, mats]);
  useFrame(({ camera }) => {
    const seen = roomsFor(camera);
    for (const { mesh, rooms } of merged) {
      let any = false;
      rooms.forEach((id, i) => { const on = seen.has(id); any ||= on; mesh.setVisibleAt(i, on); });
      mesh.visible = any;
    }
  });
  useDispose(() => merged.forEach(({ mesh }) => mesh.dispose()), [merged]);
  useStats("shell", merged.length, merged.reduce((n, { tris }) => n + tris, 0));
  return <>{merged.map(({ k, mesh }) => <primitive key={k} object={mesh} />)}</>;
}

const picture = new Frustum(), toPicture = new Matrix4();
const GATE_BOX = new Box3(new Vector3(-GATE.fenceTo - 1, 0, GATE.z - 6), new Vector3(GATE.fenceTo + 1, 13, GATE.z + 2)), PAVILION_BALL = new Sphere(new Vector3(PAVILION.at[0], 2.5, PAVILION.at[2]), 4.2);
function Exterior() {
  const mats = getMansionMaterials();
  const phone = useMemo(isPhone, []);
  const parts = useMemo(() => {
    const grounds = buildGrounds(phone);
    return Object.entries(buildExterior(phone)).map(([k, shell]) => {
      // The gate and pavilion follow the house in the same mesh and are always drawn.
      const own = shell.index ? shell.index.count : shell.attributes.position.count, extra = grounds[k];
      // The cards of the doors stay last, so that they can be left out.
      const geometry = extra ? mergeGeometries(k === "card" ? [...extra, shell] : [shell, ...extra])! : shell;
      geometry.userData.doors = shell.userData.doors;
      if (extra) [shell, ...extra].forEach((x) => x.dispose());
      geometry.computeBoundingSphere();
      return { k, geometry, show: k === "card" ? null : sortByFace(geometry, own) };
    });
  }, [phone]);
  const cards = useRef<Mesh>(null);
  useDispose(() => { parts.forEach((p) => p.geometry.dispose()); }, [parts]);
  useStats("exterior", parts.length + 1, parts.reduce((n, p) => n + trisOf(p.geometry), 2));
  useFrame(({ camera }) => {
    const inside = camera.position.x > -48 && camera.position.x < 48 && camera.position.z < -6 && camera.position.z > -50.4 && camera.position.y < ROOF.y;
    if (cards.current) {
      cards.current.visible = !inside;
      // The rooms behind the front doors and the balcony door are drawn from close by. Further off a card stands in for them.
      const { geometry } = cards.current, all = geometry.index!.count, doors = (geometry.userData.doors as number) ?? 0;
      const front = Math.hypot(camera.position.x, camera.position.y - FLOOR_BASE, camera.position.z + 6) > 30, upstairs = playerState.y > floorY(1) - 1;
      geometry.setDrawRange(0, front ? all : upstairs ? all - doors : all - doors / 2);
    }
    // Standing in the front doorway and looking in, the front wall is all round the picture but never in it.
    const { x, z } = camera.position, look = camera.matrixWorld.elements;
    // Sides of the house the camera has its back to.
    const behind: Partial<Record<Face, boolean>> = {
      front: z > -3.5 ? looksAway(camera, 0, 1) : z < -10 && looksAway(camera, 0, -1), back: z < -53.5 ? looksAway(camera, 0, -1) : z > -46 && looksAway(camera, 0, 1),
      east: x > 51 ? looksAway(camera, 1, 0) : x < 44 && looksAway(camera, -1, 0), west: x < -51 ? looksAway(camera, -1, 0) : x > -44 && looksAway(camera, 1, 0),
      terrace: z > -50 && looksAway(camera, 0, 1),
    };
    // The gate and the pavilion stand by themselves, so they are left out whenever their own box is outside the picture.
    picture.setFromProjectionMatrix(toPicture.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    behind.gate = !picture.intersectsBox(GATE_BOX); behind.pavilion = !picture.intersectsSphere(PAVILION_BALL);
    // Measured to the middle of the front, so the walls are a little nearer than this from the side.
    const near = Math.hypot(x, camera.position.y, z + 6) < FAR, avenue = onAvenue(camera.position);
    const inward = porchBehind(z, look[10], look[9]), doorway = inward && Math.abs(x) < .9;
    for (const { k, show } of parts) show?.((face) => (k === "fresco" && face === "roof") || !behind[sideOf(face)] && !(doorway && sideOf(face) === "front") && !(inward && face === "porch") && faceInView(face, camera.position), near, avenue && (mats[k] ?? mats.stone).side === FrontSide);
  });
  return <>
    <group>{parts.map(({ k, geometry }) => (
      <mesh key={k} ref={k === "card" ? cards : undefined} geometry={geometry} material={mats[k] ?? mats.stone} matrixAutoUpdate={false} renderOrder={k === "glass" ? 2 : 0} />
    ))}</group>
  </>;
}

/** Iron spiral stair in the sky lounge, up to the roof. */
function SpiralStair() {
  const mats = getMansionMaterials();
  const root = useRef<Group>(null);
  const parts = useMemo(() => {
    const B = new Builder(), { x, z, radius } = ROOF.stair, y = floorY(2), rise = ROOF.y - y, n = 26;
    B.column("green", x, y, z, .09, rise, "#23302c", 10);
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 + i / 12 * Math.PI * 2, h = y + (i + 1) * rise / n;
      B.geometry("marble", new BoxGeometry(radius - .1, .06, .46).translate(radius / 2, 0, 0).rotateY(-a).translate(x, h, z), "#f1eadb");
      B.column("green", x + Math.cos(a) * (radius - .08), h, z + Math.sin(a) * (radius - .08), .018, .95, "#23302c", 5);
      B.geometry("gold", new BoxGeometry(.05, .05, .7).rotateY(-a).translate(x + Math.cos(a) * (radius - .08), h + .97, z + Math.sin(a) * (radius - .08)), "#d9b46a");
    }
    return Object.entries(B.build());
  }, []);
  useDispose(() => parts.forEach(([, g]) => g.dispose()), [parts]);
  useFrame(() => { if (root.current) root.current.visible = Math.abs(playerState.y - floorY(2)) < 2 && playerState.z > -34; });
  return <group ref={root} visible={false}>{parts.map(([k, g]) => <mesh key={k} geometry={g} material={mats[k] ?? mats.stone} />)}</group>;
}

/* ------------------------------ labels ------------------------------ */
function panelFor(frame: Frame) {
  const e = frame.exhibit;
  if (e.kind === "project" || e.kind === "experiment") return () => openWorldPanel({ kind: e.kind, slug: e.slug });
  if (e.kind === "skill" || e.kind === "journey") return () => openWorldPanel({ kind: e.kind, index: e.index });
  if (e.kind === "contact" || e.kind === "guide" || e.kind === "guestbook") return () => openWorldPanel({ kind: e.kind });
  if (e.kind === "resume") return () => { window.open(profile.resumeUrl, "_blank", "noopener"); };
  return null;
}
const NO_NOTES: WallNote[] = [];
function RoomLabels({ id }: { id: string }) {
  // Only the guestbook wall changes while the visitor is here.
  const wall = useWallNotes();
  const notes = FRAMES.some((f) => f.room === id && f.exhibit.kind === "guestbook") ? wall : NO_NOTES;
  const sheet = useMemo(() => buildLabelSheet(labelItemsFor(id, notes)), [id, notes]);
  useDispose(() => { sheet?.geometry.dispose(); sheet?.texture.dispose(); }, [sheet]);
  useStats(`labels-${id}`, sheet ? 1 : 0, sheet ? trisOf(sheet.geometry) : 0);
  const mesh = useRef<Mesh>(null);
  useFrame(({ camera }) => { if (mesh.current) mesh.current.visible = roomsFor(camera).has(id); });
  if (!sheet) return null;
  const click = (event: ThreeEvent<MouseEvent>) => {
    const item = sheet.items[(event.faceIndex ?? 0) >> 1];
    const act = item?.frame ? panelFor(item.frame) : null;
    if (act) { event.stopPropagation(); act(); }
  };
  const hover = (event: ThreeEvent<PointerEvent>) => {
    const item = sheet.items[(event.faceIndex ?? 0) >> 1];
    document.body.style.cursor = item?.frame && panelFor(item.frame) ? "pointer" : "";
  };
  return <mesh ref={mesh} geometry={sheet.geometry} frustumCulled={false} onClick={click} onPointerMove={hover} onPointerOut={() => { document.body.style.cursor = ""; }}>
    <meshBasicMaterial map={sheet.texture} toneMapped={false} />
  </mesh>;
}

/* ---------------------------- pictures / art ---------------------------- */
function WorkPicture({ frame, src, onOpen }: { frame: Frame; src: string; onOpen: () => void }) {
  const map = useTexture(src);
  map.colorSpace = SRGBColorSpace;
  const h = frame.w * 0.5625;
  return <mesh position={[frame.x + Math.sin(frame.rotY) * 0.08, frame.y, frame.z + Math.cos(frame.rotY) * 0.08]} rotation-y={frame.rotY}
    onClick={(e) => { e.stopPropagation(); onOpen(); }}
    onPointerOver={() => { document.body.style.cursor = "pointer"; }} onPointerOut={() => { document.body.style.cursor = ""; }}>
    <planeGeometry args={[frame.w, h]} /><meshBasicMaterial map={map} toneMapped={false} />
  </mesh>;
}
function Portrait({ frame, src }: { frame: Frame; src: string }) {
  const map = useTexture(src);
  map.colorSpace = SRGBColorSpace;
  const image = map.image as { width: number; height: number };
  const ratio = image.width / image.height;
  const h = Math.min(frame.h, frame.w / ratio);
  return <mesh position={[frame.x + Math.sin(frame.rotY) * 0.08, frame.y, frame.z + Math.cos(frame.rotY) * 0.08]} rotation-y={frame.rotY} onClick={(e) => { e.stopPropagation(); openWorldPanel({ kind: "contact" }); }}>
    <planeGeometry args={[h * ratio, h]} /><meshBasicMaterial map={map} toneMapped={false} />
  </mesh>;
}
function Painting({ frame, src }: { frame: Frame; src: string }) {
  const map = useTexture(src);
  map.colorSpace = SRGBColorSpace;
  return <mesh position={[frame.x + Math.sin(frame.rotY) * 0.08, frame.y, frame.z + Math.cos(frame.rotY) * 0.08]} rotation-y={frame.rotY}>
    <planeGeometry args={[frame.w, frame.h]} /><meshBasicMaterial map={map} toneMapped={false} />
  </mesh>;
}
const SHOW = projects.map((p) => p.image?.src).filter((x): x is string => !!x);
/** Theatre screen: project screenshots, under the recordings once those play. */
function Slideshow({ frame }: { frame: Frame }) {
  const maps = useTexture(SHOW);
  const list = useMemo(() => (Array.isArray(maps) ? maps : [maps]), [maps]);
  const mat = useRef<MeshBasicMaterial>(null);
  const at = useRef({ i: 0, t: 0 });
  useEffect(() => { list.forEach((m) => { m.colorSpace = SRGBColorSpace; }); if (mat.current) { mat.current.map = list[0]; mat.current.needsUpdate = true; } }, [list]);
  useFrame((_, dt) => {
    at.current.t += dt;
    if (at.current.t < 4 || !mat.current) return;
    at.current.t = 0; at.current.i = (at.current.i + 1) % list.length;
    mat.current.map = list[at.current.i]; mat.current.needsUpdate = true;
  });
  const w = Math.min(frame.w - 0.8, (frame.h - 0.8) * 16 / 9), h = w * 9 / 16;
  return <mesh position={[frame.x + Math.sin(frame.rotY) * 0.08, frame.y, frame.z + Math.cos(frame.rotY) * 0.08]} rotation-y={frame.rotY}>
    <planeGeometry args={[w, h]} /><meshBasicMaterial ref={mat} toneMapped={false} />
  </mesh>;
}
const REEL = [...projects, ...experiments].flatMap((p) => p.demo ? [p.demo.video] : []);
const spotOf = (f: Frame) => ({ position: [f.x + Math.sin(f.rotY) * 0.08, f.y, f.z + Math.cos(f.rotY) * 0.08] as [number, number, number], rotY: f.rotY, room: f.room });
/** Draws a picture only while no wall is in front of it. */
function Unhidden({ frame, children }: { frame: Frame; children: ReactNode }) {
  const root = useRef<Group>(null), wait = useRef(0);
  const { at, r } = useMemo(() => ({ at: { x: frame.x + Math.sin(frame.rotY) * .2, y: frame.y, z: frame.z + Math.cos(frame.rotY) * .2 }, r: Math.hypot(frame.w, frame.h) / 2 }), [frame]);
  useFrame(({ camera }) => {
    if (!root.current || wait.current-- > 0) return;
    wait.current = 2;
    root.current.visible = roomsFor(camera).has(frame.room) && inView(camera.position, at, r);
  });
  return <group ref={root}>{children}</group>;
}
function RoomArt({ id }: { id: string }) {
  const frames = FRAMES.filter((f) => f.room === id);
  return <>{frames.map((f) => <Unhidden key={f.id} frame={f}><Exhibit f={f} /></Unhidden>)}</>;
}
function Exhibit({ f }: { f: Frame }) {
  const e = f.exhibit;
  if (e.kind === "project" || e.kind === "experiment") {
    const { kind, slug } = e;
    const work = (kind === "project" ? projects : experiments).find((w) => w.slug === slug), onOpen = () => openWorldPanel({ kind, slug });
    if (work && "live" in work && work.live) return <LiveScreen demo={work.live} spot={spotOf(f)} width={f.w} onOpen={onOpen} />;
    const src = work?.demo?.poster ?? work?.image?.src;
    if (!src) return null;
    return <Suspense fallback={null}>
      <WorkPicture frame={f} src={src} onOpen={onOpen} />
      {work?.demo ? <VideoScreen sources={[work.demo.video]} spot={spotOf(f)} width={f.w} onOpen={onOpen} /> : null}
    </Suspense>;
  }
  if (e.kind === "painting") return <Suspense fallback={null}><Painting frame={f} src={e.src} /></Suspense>;
  if (e.kind === "screen") return <Suspense fallback={null}><Slideshow frame={f} /><VideoScreen sources={REEL} spot={spotOf(f)} width={Math.min(f.w - 0.8, (f.h - 0.8) * 16 / 9)} near={40} /></Suspense>;
  if (e.kind === "image") return <Suspense fallback={null}><Portrait frame={f} src={e.src} /></Suspense>;
  if (e.kind === "model") return <Suspense fallback={null}>
    <Model name="art-poplars" height={f.h} animation={false} position={[f.x + Math.sin(f.rotY) * 0.4, f.y - f.h / 2, f.z + Math.cos(f.rotY) * 0.4]} rotation-y={f.rotY} />
  </Suspense>;
  return null;
}

/* ------------------------------- props ------------------------------- */
const frustum = new Frustum(), viewProjection = new Matrix4(), doorway = new Sphere();
type Part = { geometry: BufferGeometry; material: Material };
/** One see-through (transmission) material makes three.js draw the whole view twice, so glass is plainly transparent. */
function plainGlass(material: Material) {
  const m = material as MeshPhysicalMaterial;
  if (m.transmission > 0) { m.transmission = 0; m.transparent = true; m.opacity = .35; m.depthWrite = false; m.needsUpdate = true; }
  m.forceSinglePass = true; // two-sided glass would draw twice
  if (m.isMeshStandardMaterial && !m.userData.beam) { m.userData.beam = true; m.onBeforeCompile = inWindowLight; m.customProgramCacheKey = () => "prop-beam"; m.needsUpdate = true; }
  return material;
}
const partCache = new Map<PropKey, Part[]>();
function PropGroup({ m, items }: { m: PropKey; items: Placed[] }) {
  const { scene } = useGLTF(propUrl(m, isPhone()));
  const parts = useMemo(() => {
    let cached = partCache.get(m);
    if (!cached) {
      scene.updateMatrixWorld(true);
      const box = new Box3().setFromObject(scene);
      const size = box.getSize(new Vector3()), centre = box.getCenter(new Vector3());
      const spec = PROPS[m] as { h?: number; len?: number; hang?: boolean };
      const factor = spec.h ? spec.h / size.y : spec.len ? spec.len / Math.max(size.x, size.z) : 1;
      const norm = new Matrix4().makeScale(factor, factor, factor).multiply(new Matrix4().makeTranslation(-centre.x, spec.hang ? -box.max.y : -box.min.y, -centre.z));
      const out: Part[] = [];
      scene.traverse((o: Object3D) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh || (mesh as unknown as { isSkinnedMesh?: boolean }).isSkinnedMesh) return;
        const geometry = toFloat(mesh.geometry);
        geometry.applyMatrix4(norm.clone().multiply(mesh.matrixWorld));
        out.push({ geometry, material: plainGlass(mesh.material as Material) });
      });
      partCache.set(m, (cached = out));
    }
    return cached;
  }, [scene, m]);
  const refs = useRef<(InstancedMesh | null)[]>([]);
  const placed = useMemo(() => {
    const q = new Quaternion(), e = new Euler(), p = new Vector3(), s = new Vector3();
    const hang = (PROPS[m] as { hang?: boolean }).hang;
    const box = new Box3();
    for (const { geometry } of parts) { geometry.computeBoundingBox(); box.union(geometry.boundingBox!); }
    const bounds = box.getBoundingSphere(new Sphere());
    return items.map((it) => {
      const room = ROOMS.find((r) => r.id === it.room)!;
      const topY = floorY(room.floor) + 7 * (room.storeys ?? 1) - 0.05 - it.y;
      const matrix = new Matrix4().compose(p.set(it.x, hang ? topY : floorY(it.floor) + it.y, it.z), q.setFromEuler(e.set(0, it.rotY, 0)), s.setScalar(it.scale));
      return { room: it.room, matrix, sphere: bounds.clone().applyMatrix4(matrix) };
    });
  }, [items, parts, m]);
  // Only pieces in view, and not behind a wall, are drawn: the instance list is rewritten when that set changes.
  // A new batch starts hidden, because it is drawn once before this first runs, and then with every piece in it.
  const shown = useRef("");
  useEffect(() => { shown.current = ""; }, [placed]);
  useFrame(({ camera }) => {
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(viewProjection);
    const rooms = roomsFor(camera), seen = placed.filter((it) => rooms.has(it.room) && frustum.intersectsSphere(it.sphere) && inView(camera.position, it.sphere.center, it.sphere.radius)
      // Through a window from across the garden a chair is a few pixels, and costs as much to draw as one beside you.
      && camera.position.distanceTo(it.sphere.center) < Math.max(38, it.sphere.radius * 30));
    const key = seen.map((it) => placed.indexOf(it)).join() || "none";
    if (key === shown.current) return;
    shown.current = key;
    for (const mesh of refs.current) {
      if (!mesh) continue;
      seen.forEach((it, i) => mesh.setMatrixAt(i, it.matrix));
      mesh.count = seen.length; mesh.visible = seen.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  });
  useStats(`prop-${m}`, parts.length, parts.reduce((n, p) => n + trisOf(p.geometry) * items.length, 0));
  return <>{parts.map((part, i) => (
    <instancedMesh key={`${m}-${i}-${items.length}`} ref={(r) => { refs.current[i] = r; }} args={[part.geometry, part.material, items.length]} visible={false} frustumCulled={false} matrixAutoUpdate={false} />
  ))}</>;
}
function Props({ ids }: { ids: string[] }) {
  const [tier, setTier] = useState(worldQuality.tier);
  useEffect(() => {
    const on = () => setTier(worldQuality.tier);
    window.addEventListener(QUALITY_EVENT, on);
    return () => window.removeEventListener(QUALITY_EVENT, on);
  }, []);
  const groups = useMemo(() => {
    const by = new Map<PropKey, Placed[]>();
    for (const p of PLACED) {
      if (!ids.includes(p.room) || p.m === "bookcase" || p.m === "wardrobe") continue;
      if (tier === "low" && SMALL.includes(p.m)) continue;
      (by.get(p.m) ?? by.set(p.m, []).get(p.m)!).push(p);
    }
    return [...by.entries()];
  }, [ids, tier]);
  return <>{groups.map(([m, items]) => <Suspense key={m} fallback={null}><PropGroup m={m} items={items} /></Suspense>)}</>;
}

/* ------------------------------- lights ------------------------------- */
const POOL = 3;
function RoomLights({ ids }: { ids: string[] }) {
  const lights = useRef<(PointLight | null)[]>([]);
  const tint = useMemo(() => new Color(), []);
  const goal = useMemo(() => new Vector3(), []);
  const anchors = useMemo(() => ANCHORS.filter((a) => ids.includes(a.room)), [ids]);
  useFrame(({ camera }, delta) => {
    const inside = camera.position.x > -48 && camera.position.x < 48 && camera.position.z < -6 && camera.position.z > -50.4 && camera.position.y < ROOF.y;
    const ranked = anchors
      .map((a) => ({ a, d: Math.hypot(a.x - camera.position.x, a.z - camera.position.z) + Math.abs(a.y - camera.position.y) * 1.5 }))
      .sort((p, q) => p.d - q.d);
    for (let i = 0; i < POOL; i++) {
      const light = lights.current[i];
      const pick = ranked[i];
      if (!light) continue;
      const want = inside && pick ? 1 : 0;
      light.intensity += ((want * 14) - light.intensity) * Math.min(1, delta * 6);
      if (pick) { light.position.lerp(goal.set(pick.a.x, pick.a.y, pick.a.z), Math.min(1, delta * 8)); light.color.lerp(tint.set(pick.a.color), 0.1); }
    }
    mansionFill.value += ((inside ? 0.4 : 0.36) - mansionFill.value) * Math.min(1, delta * 4);
  });
  return <>{Array.from({ length: POOL }, (_, i) => <pointLight key={i} ref={(r) => { lights.current[i] = r; }} intensity={0} distance={22} decay={1.4} color="#ffe2a8" />)}</>;
}

/** What an open outside door shows while the rooms are not drawn: a small plain entrance, so that nobody looks right through the house. */
function buildDoorways() {
  const B = new Builder(), depth = 2.4, high = STOREY - .4;
  for (const d of OUTER) {
    const wide = d.width + .8, inward = -d.outward;
    // Turned so that +z runs into the house from the doorway.
    const turn = d.axis === "x" ? (inward > 0 ? 0 : Math.PI) : inward * Math.PI / 2;
    const put = (g: PlaneGeometry, color: string) => B.geometry("wall", g.rotateY(turn).translate(d.axis === "x" ? d.x : d.line, d.base, d.axis === "x" ? d.line : d.z), color);
    put(new PlaneGeometry(wide, high).rotateY(Math.PI).translate(0, high / 2, depth), "#cdb48c");
    for (const side of [-1, 1]) put(new PlaneGeometry(depth, high).rotateY(-side * Math.PI / 2).translate(side * wide / 2, high / 2, depth / 2), "#bfa67f");
    put(new PlaneGeometry(wide, depth).rotateX(-Math.PI / 2).translate(0, .02, depth / 2), "#8d6f4c");
    put(new PlaneGeometry(wide, depth).rotateX(Math.PI / 2).translate(0, high, depth / 2), "#e2d2b2");
  }
  return B.build();
}

/* -------------------------------- root -------------------------------- */
/** The rooms behind the front doors. */
const FIRST_ROOMS = ["vestibule", "hall"];
export function Mansion() {
  // Outside at the gate nothing of the rooms can be seen, so they do not hold up the first picture. A link to a room starts with them.
  const [ids, setIds] = useState<string[]>(() => PLACES.find((p) => p.id === new URLSearchParams(window.location.search).get("place"))?.floor === undefined ? [] : FIRST_ROOMS);
  const [shell, setShell] = useState(ids);
  const shellKey = useRef(ids.join());
  const key = useRef(ids.join());
  // Fetched once the world is up, so that the front rooms are furnished by the time somebody has walked to the door.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const phone = isPhone();
      for (const url of new Set(PLACED.filter((p) => FIRST_ROOMS.includes(p.room)).map((p) => propUrl(p.m, phone)))) useGLTF.preload(url);
      for (const p of PEDESTALS) if (FIRST_ROOMS.includes(p.room)) useGLTF.preload(objectUrl(p.object));
    }, 4000);
    return () => window.clearTimeout(timer);
  }, []);
  const elapsed = useRef(1);
  getMansionMaterials();
  useFrame(({ camera }, delta) => {
    elapsed.current += delta;
    if (elapsed.current < 0.25) return;
    elapsed.current = 0;
    const { x, y, z } = camera.position;
    let set: Set<string>;
    const inside = insideHall(x, z, y);
    const here = roomAt(x, z, y - 1.7);
    setMansionState(inside, here?.id ?? "", !!here?.open);
    if (inside || (here && Math.abs(x) < 17 && z > -9)) set = mountSet(here?.id ?? "vestibule");
    else set = roomsFromOutside(x, y, z);
    // The camera can back across a threshold while the visitor looks
    // through two or more doors. Keep the distant walls and floors, without
    // loading their furniture, lights or exhibits. Look all around so a
    // camera turn does not rebuild the merged shell.
    const walls = new Set(set);
    if (here && inside) {
      const visible = roomsInSight(camera.position);
      for (const room of ROOMS) {
        if (!visible.has(room.id)) continue;
        const base = floorY(room.floor);
        if (y >= base && y <= base + STOREY * (room.storeys ?? 1)) walls.add(room.id);
      }
    }
    const shellIds = [...walls].sort(), signature = shellIds.join(",");
    if (signature !== shellKey.current) { shellKey.current = signature; setShell(shellIds); }
    roomsDrawn.ids = set;
    const next = [...set].sort().join(",");
    if (next !== key.current) { key.current = next; setIds([...set].sort()); }
  });
  useDispose(() => { clearGeoCache(); disposeMansionMaterials(); }, []);
  const stable = useMemo(() => ids, [ids]);
  // Seen from outside, the rooms show only at an open doorway that faces the camera, and only from where any would be mounted.
  // A phone waits until the doorway fills more of the picture, because the rooms are 25,000 triangles. Until then `doorways` stands in.
  const interior = useRef<Group>(null), doorways = useRef<Group>(null), reach = useMemo(() => isPhone() ? 16 : 40, []);
  const entrances = useMemo(() => Object.values(buildDoorways()), []);
  useDispose(() => entrances.forEach((g) => g.dispose()), [entrances]);
  // Decided right before drawing: earlier in the frame the camera can still be where it was, and on a cut to another place
  // the rooms would be drawn once more from there.
  const scene = useThree((state) => state.scene);
  useEffect(() => {
    const before = scene.onBeforeRender;
    scene.onBeforeRender = (_renderer, _scene, camera) => {
      if (!interior.current || !doorways.current) return;
      const { x, y, z } = camera.position;
      if (insideHall(x, z, y) || roomAt(x, z, y - 1.7)) { interior.current.visible = true; doorways.current.visible = false; return; }
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(viewProjection);
      interior.current.visible = doorsFacing(x, z).some((d) => { if (Math.hypot(d.x - x, d.y - y, d.z - z) > reach) return false; doorway.center.set(d.x, d.y, d.z); doorway.radius = d.r; return frustum.intersectsSphere(doorway); });
      doorways.current.visible = !interior.current.visible;
    };
    return () => { scene.onBeforeRender = before; };
  }, [scene, reach]);
  const shades = useMemo(() => SHADES.filter((s) => ids.includes(s.room)), [ids]);
  return (
    <group>
      <Exterior /><WindowLight />
      <SpiralStair />
      <EntranceDoors />
      <group ref={interior}>
        {shell.length > 0 && <MergedShell ids={shell} />}
        {stable.map((id) => <RoomLabels key={id} id={id} />)}
        {stable.map((id) => <RoomArt key={id} id={id} />)}
        {/* The wardrobe is drawn with its room; this box only takes the click, so it is never drawn. */}
        {stable.includes("master") ? <mesh visible={false} position={[WARDROBE.x - .35, WARDROBE.floor + WARDROBE.height / 2, WARDROBE.z]} {...clickToOpen(() => openWorldPanel({ kind: "wardrobe" }))}><boxGeometry args={[.7, WARDROBE.height, WARDROBE.width]} /></mesh> : null}
        <Props ids={stable} />
        <ContactShadows items={shades} />
        <Pedestals ids={stable} />
      </group>
      <group ref={doorways}>{entrances.map((g, i) => <mesh key={i} geometry={g} material={getMansionMaterials().wall} />)}</group>
      <RoomLights ids={stable} />
    </group>
  );
}
