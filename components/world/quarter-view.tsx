"use client";

import { type ThreeEvent, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, CircleGeometry, Color, InstancedMesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace, Vector4, type Group } from "three";
import { experiments, projects } from "@/content/projects/projects";
import type { Season } from "./climate";
import { NOISE } from "./env-glsl";
import { useWorldMaterial } from "./env-materials";
import { envUniforms } from "./env-state";
import { TreeField, type TreeSpot } from "./env-trees";
import { glowing } from "./glow";
import { VideoScreen } from "./live-screens";
import { Near } from "./model";
import { YardCat } from "./people-cats";
import { type AtlasCell, coverPicture, fitText, signPicture, usePictureAtlas } from "./picture-atlas";
import { clickToOpen, openWorldPanel, QUARTER_GAMES } from "./places";
import { playerState } from "./player-state";
import { isPhone } from "./quality";
import { BANYAN, findAt, FINDS, HOUSES, inQuarter, QUARTER, ROOM_H, SIGNS } from "./quarter";
import { ATLAS, buildQuarter, DIALS, type QuarterParts, SCREENS } from "./quarter-build";
import { toast } from "./secrets";
import { displayFont } from "./textures";
import { useDispose } from "./use-dispose";
import { createCone } from "./view-cone";
import { Squares } from "./squares";

const TELUGU = '"Telugu Sangam MN", "Kohinoor Telugu", "Noto Sans Telugu", "Nirmala UI", sans-serif';
const CELLS: AtlasCell[] = [
  ...QUARTER_GAMES.map((slug): AtlasCell => {
    const e = experiments.find((q) => q.slug === slug)!;
    return { src: e.image ? signPicture(e.image.src) : undefined, draw: (g, picture) => {
      g.fillStyle = "#0e1a22"; g.fillRect(0, 0, 1024, 576);
      if (picture) coverPicture(g, picture, 0, 0, 1024, 576);
      g.fillStyle = "rgba(10,18,24,.82)"; g.fillRect(0, 456, 1024, 120);
      g.fillStyle = "#ffe2a8"; g.textAlign = "center"; g.textBaseline = "middle"; fitText(g, e.title, 512, 518, 940, 76, 700, displayFont());
    } };
  }),
  ...Array.from({ length: Math.ceil(SIGNS.length / 3) }, (_, c): AtlasCell => ({ draw: (g) => {
    SIGNS.slice(c * 3, c * 3 + 3).forEach(([telugu, english, back], i) => {
      const y = i * 192;
      g.fillStyle = back; g.fillRect(0, y, 1024, 192);
      g.strokeStyle = "#e7c27a"; g.lineWidth = 7; g.strokeRect(14, y + 14, 996, 164);
      g.textBaseline = "middle"; g.fillStyle = "#ffe9bf"; g.textAlign = "left"; fitText(g, telugu, 52, y + 98, 450, 104, 700, TELUGU);
      g.textAlign = "right"; g.fillStyle = "#fff8e8"; fitText(g, english, 972, y + 100, 440, 82, 700, displayFont());
    });
  } })),
];

/** Middle and half size of each room, a little over so that its walls are lit too. */
const LIT = HOUSES.flatMap(({ room: r }) => r ? [new Vector4((r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2, (r.maxX - r.minX) / 2 + .05, (r.maxZ - r.minZ) / 2 + .05)] : []);
/** Lime plaster that has weathered: stains under the eaves, damp and bare brick near the ground. Roofs get rows of tiles and windows a light after dark. */
function createWalls() {
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: .9 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uDark: envUniforms.uNight, uRooms: { value: LIT }, uZenith: envUniforms.uZenith, uHorizon: envUniforms.uHorizon });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aKind; attribute vec3 aEdge; varying vec3 vEdge; varying float vKind; varying vec3 vAt; varying vec3 vFace;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvKind = aKind; vEdge = aEdge; vAt = position; vFace = normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying float vKind; varying vec3 vAt, vFace, vEdge; uniform float uDark; uniform vec3 uZenith, uHorizon; uniform vec4 uRooms[${LIT.length}]; vec3 qLight;
      ${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        qLight = vec3(0.);
        vec3 n = abs(normalize(vFace)); float along = n.x > n.z ? vAt.z : vAt.x, seen = length(cameraPosition - vAt);
        if (vKind < .5) {
          vec2 q = vec2(along, vAt.y);
          float stain = eFbm(q * vec2(.55, .3)), fine = eNoise(q * 7.) * .5 + eNoise(q * 19.) * .5;
          diffuseColor.rgb *= .84 + stain * .3 + (fine - .5) * .09 * smoothstep(40., 8., seen);
          float streak = eNoise(vec2(along * 3.1, vAt.y * .22)); diffuseColor.rgb *= 1. - .16 * smoothstep(.55, .95, streak) * step(n.y, .5);
          float bare = smoothstep(.56, .6, eFbm(q * 1.15 + 7.) + (.95 - vAt.y) * .13) * step(n.y, .5) * smoothstep(60., 20., seen);
          vec2 b = vec2(along / .24, vAt.y / .085); b.x += .5 * step(.5, fract(b.y * .5)); vec2 e = fract(b);
          vec3 brick = mix(vec3(.42, .19, .12) * (.75 + eHash(floor(b)) * .5), vec3(.5, .44, .37), max(step(e.x, .07), step(e.y, .14)));
          diffuseColor.rgb = mix(diffuseColor.rgb, brick, bare * .9);
          diffuseColor.rgb *= mix(.72, 1., smoothstep(0., .7, vAt.y + stain * .4));
          // Edge wear: corners lose their paint first, then the plaster under it. Shade gathers under the eaves.
          float corner = min(vEdge.x, vEdge.y), bite = eNoise(q * vec2(2.3, 3.1)) * .65 + eNoise(q * 15.) * .35, close = smoothstep(75., 25., seen);
          float rubbed = smoothstep(.03, -.03, corner - (bite - .3) * .34) * close, broken = smoothstep(.02, -.02, corner - (bite - .52) * .4) * close;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .57, .48) * (.8 + fine * .35), rubbed);
          diffuseColor.rgb = mix(diffuseColor.rgb, brick, broken);
          diffuseColor.rgb *= mix(.6, 1., smoothstep(0., .8, vEdge.z + (stain - .5) * .3));
        } else if (vKind < 1.5) {
          vec2 t = n.x > n.z ? vec2(vAt.z / .28, vAt.y / .12) : vec2(vAt.x / .28, vAt.y / .12); vec2 f = fract(t);
          float near = smoothstep(55., 14., seen);
          diffuseColor.rgb *= mix(.92, (.62 + .5 * sin(f.x * 3.1416)) * (.8 + .25 * f.y), near) * (.82 + .36 * eHash(floor(t)) * near + .18 * eFbm(vAt.xz * .6));
        } else if (vKind > 2.5) {
          float own = fract(vKind + .0001) / .9, on = step(.4, own), wide = vEdge.x + vEdge.y;
          // A pane set back in its wall: curtains inside, sky on the glass, shade from the frame above and beside it.
          vec3 N = normalize(vFace), V = normalize(cameraPosition - vAt), R = reflect(-V, N);
          float drawn = wide * mix(.08, .46, fract(own * 13.7)), cloth = smoothstep(.02, -.02, min(vEdge.x, vEdge.y) - drawn) * step(wide, 1.5);
          vec3 inside = mix(vec3(.045, .05, .055), mix(vec3(.5, .43, .33), vec3(.42, .24, .2), step(.6, fract(own * 5.3))) * (.72 + .28 * sin(along * 46.)), cloth);
          float rim = smoothstep(0., .17, vEdge.z) * smoothstep(0., .07, vEdge.x) * smoothstep(0., .07, vEdge.y);
          float bar = step(wide, 1.5) * max(step(abs(vEdge.x - vEdge.y), .05), step(abs(vEdge.z - .51), .025)) * smoothstep(60., 30., seen);
          float glass = (.1 + .9 * pow(1. - max(0., dot(N, V)), 4.)) * (1. - bar);
          diffuseColor.rgb = mix(inside * (.35 + .65 * rim), vec3(.2, .13, .08), bar);
          qLight = mix(uHorizon, uZenith, sqrt(clamp(R.y, 0., 1.))) * glass * (.45 + .55 * rim) * .8;
          qLight += mix(vec3(1., .6, .26), vec3(1., .74, .42), fract(own * 7.)) * on * (1. - bar) * mix(1., .55, cloth) * (uDark * (.5 + .22 * eNoise(vec2(along, vAt.y) * 1.7)) + .05);
        }
        // The rooms have a lamp of their own.
        for (int i = 0; i < ${LIT.length}; i++) {
          vec4 room = uRooms[i];
          if (vAt.y < ${(ROOM_H + .03).toFixed(2)} && all(lessThan(abs(vAt.xz - room.xy), room.zw))) qLight += diffuseColor.rgb * vec3(1., .82, .58) * (.42 + uDark * .5) / (1. + .07 * dot(vAt - vec3(room.x, 2.9, room.y), vAt - vec3(room.x, 2.9, room.y)));
        }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nif (vKind > 2.5) roughnessFactor = .25;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += qLight;");
  };
  mat.customProgramCacheKey = () => "quarter-walls-worn";
  return mat;
}

/** The clocks in the clockmaker's shop, all showing the visitor's own time. */
function Dials() {
  const root = useRef<Group>(null), wait = useRef(0);
  const parts = useMemo(() => {
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 256;
    const g = canvas.getContext("2d")!; g.translate(128, 128);
    g.fillStyle = "#6f4a2c"; g.beginPath(); g.arc(0, 0, 128, 0, 7); g.fill(); g.fillStyle = "#fbf4e2"; g.beginPath(); g.arc(0, 0, 108, 0, 7); g.fill();
    g.fillStyle = "#2a2320"; g.font = "700 30px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle";
    for (let h = 1; h <= 12; h++) g.fillText(String(h), Math.sin(h * Math.PI / 6) * 86, -Math.cos(h * Math.PI / 6) * 86);
    const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace;
    const face = new CircleGeometry(1, 28), hand = new PlaneGeometry(1, 1).translate(0, .42, 0), paper = new MeshStandardMaterial({ map, roughness: .6, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: .18 }), ink = new MeshBasicMaterial({ color: "#1c1815" });
    const faces = new InstancedMesh(face, paper, DIALS.length), hands = new InstancedMesh(hand, ink, DIALS.length * 3), o = new Object3D();
    DIALS.forEach((d, i) => { o.position.set(d.x, d.y, d.z); o.rotation.set(0, d.facing, 0); o.scale.setScalar(d.r); o.updateMatrix(); faces.setMatrixAt(i, o.matrix); });
    return { map, face, hand, paper, ink, faces, hands, o };
  }, []);
  useDispose(() => { parts.map.dispose(); parts.face.dispose(); parts.hand.dispose(); parts.paper.dispose(); parts.ink.dispose(); parts.faces.dispose(); parts.hands.dispose(); }, [parts]);
  useFrame((_, delta) => {
    if ((wait.current -= delta) > 0) return;
    wait.current = .25;
    const here = Math.hypot(playerState.x + 69, playerState.z - 150) < 13;
    if (root.current) root.current.visible = here;
    if (!here) return;
    const now = new Date(), s = now.getSeconds(), m = now.getMinutes() + s / 60, h = now.getHours() % 12 + m / 60, { o, hands } = parts;
    DIALS.forEach((d, i) => [[h / 12, .5, .075], [m / 60, .74, .05], [s / 60, .78, .018]].forEach(([turn, long, wide], k) => {
      o.position.set(d.x + Math.sin(d.facing) * (.012 + k * .004), d.y, d.z + Math.cos(d.facing) * (.012 + k * .004)); o.rotation.set(0, d.facing, 0); o.rotateZ(-turn * Math.PI * 2);
      o.scale.set(wide * d.r, long * d.r, 1); o.updateMatrix(); hands.setMatrixAt(i * 3 + k, o.matrix);
    }));
    hands.instanceMatrix.needsUpdate = true;
  });
  return <group ref={root} visible={false}><primitive object={parts.faces} /><primitive object={parts.hands} /></group>;
}

const KEY = "world-quarter";
/** A note the first time somebody walks into one of the hidden places. */
function Discoveries() {
  const found = useRef<string[]>([]), wait = useRef(0);
  useEffect(() => { try { const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]"); if (Array.isArray(saved)) found.current = FINDS.map((f) => f.id).filter((id) => saved.includes(id)); } catch { /* storage may be blocked */ } }, []);
  useFrame((_, delta) => {
    if ((wait.current -= delta) > 0) return;
    wait.current = .3;
    if (playerState.y > 1.5 || !inQuarter(playerState.x, playerState.z)) return;
    const f = findAt(playerState.x, playerState.z);
    if (!f || found.current.includes(f.id)) return;
    found.current = [...found.current, f.id];
    try { localStorage.setItem(KEY, JSON.stringify(found.current)); } catch { /* storage may be blocked */ }
    toast({ title: f.title, text: `${f.text} ${found.current.length} of ${FINDS.length} hidden places found.`, sound: "star" });
  });
  return null;
}

const open = clickToOpen(() => undefined);
const click = (event: ThreeEvent<MouseEvent>) => {
  event.stopPropagation();
  const { x, z } = event.point, near = { "game-1": [-71.7, 132.7], "game-2": [-69.6, 132.5], "game-3": [-67.4, 132.5], "game-4": [-65.3, 135.2] } as const;
  const hit = SCREENS.find(([id]) => Math.hypot(x - near[id][0], z - near[id][1]) < .9);
  if (hit) openWorldPanel({ kind: "experiment", slug: QUARTER_GAMES[hit[1]] });
};
const FILM = projects.flatMap((p) => p.demo ? [p.demo.video] : []);
const SCREEN = { position: [-66.5, 3.1, 202.77] as [number, number, number], rotY: Math.PI };
const PLANTS: TreeSpot[] = [
  { x: BANYAN.x, z: BANYAN.z, s: 1.75, kind: "oak", y: .5 },
  ...([[-60.2, 135], [-45.8, 135], [-60.3, 149.6], [-45.7, 149.5], [-75.2, 190.5], [-57.8, 202.2], [-94.6, 163], [-94.8, 181.2]] as const).map(([x, z], i): TreeSpot => ({ x, z, s: .62, kind: "shrub", rot: i, y: .05 })),
];
const WHITE = new Color("#ffffff");

const DETAIL_REACH = { phone: 27, desktop: 58, room: 17 };
/** Doors, stalls and furniture as one mesh, drawing only the squares that are near and in front of the camera. */
function Sorted({ parts: { detail, cells }, walls }: { parts: QuarterParts; walls: MeshStandardMaterial }) {
  const state = useRef({ wait: 0, cone: createCone(), shown: "" });
  const reach = useMemo(() => isPhone() ? DETAIL_REACH.phone : DETAIL_REACH.desktop, []);
  useFrame(({ camera }, delta) => {
    const s = state.current;
    if ((s.wait -= delta) > 0) return;
    s.wait = .1; s.cone.aim(camera);
    const { x, y, z } = camera.position;
    const near = cells.map((c, i) => i).filter((i) => { const c = cells[i], d = Math.hypot(c.x - x, c.z - z, Math.max(0, y - 8)); return d < (c.room ? DETAIL_REACH.room : reach) && (d < 12 || s.cone.sees(c.x, c.z, 9)); }), shown = near.join();
    if (shown === s.shown) return;
    s.shown = shown;
    const index = detail.index!;
    let at = 0;
    for (const i of near) for (let k = 0; k < cells[i].count; k++) index.array[at++] = cells[i].from + k;
    detail.setDrawRange(0, at); index.needsUpdate = true;
  });
  return <mesh geometry={detail} material={walls} castShadow={!isPhone()} receiveShadow />;
}

function Details({ parts, walls, season }: { parts: QuarterParts; walls: MeshStandardMaterial; season: Season }) {
  const atlas = usePictureAtlas(CELLS, ATLAS);
  const paving = useWorldMaterial("concrete_pavers", { scale: .5, vary: .2, wet: .8, gain: 2.9, color: "#e6d2b0" });
  const mats = useMemo(() => ({ signs: new MeshBasicMaterial({ map: atlas, toneMapped: false }), lit: glowing(new MeshBasicMaterial({ vertexColors: true, toneMapped: false }), .5) }), [atlas]);
  useDispose(() => { mats.signs.dispose(); mats.lit.dispose(); }, [mats]);
  useFrame(() => { const n = envUniforms.uNight.value; mats.lit.color.copy(WHITE).multiplyScalar(.55 + n * .8); mats.signs.color.copy(WHITE).multiplyScalar(.92 - n * .22); });
  return <>
    <Sorted parts={parts} walls={walls} />
    <mesh geometry={parts.signs} material={mats.signs} onClick={click} onPointerOver={open.onPointerOver} onPointerOut={open.onPointerOut} />
    <mesh geometry={parts.lit} material={mats.lit} />
    <mesh geometry={parts.paving} material={paving} receiveShadow />
    <TreeField spots={PLANTS} season={season} shadows={false} />
    <Dials />
    <Near x={-66.5} z={197} radius={30}><VideoScreen sources={FILM} spot={SCREEN} width={7.7} near={22} onOpen={() => openWorldPanel({ kind: "directory" })} /></Near>
    <Near x={-53} z={144} radius={26}><YardCat at={{ x: -57.6, z: 144.6 }} /></Near>
  </>;
}

/** The old town. Its houses are always there; doors, signs, stalls and lights only for visitors who are close. */
export function Quarter({ season }: { season: Season }) {
  const parts = useMemo(() => buildQuarter(isPhone()), []);
  const walls = useMemo(createWalls, []);
  useDispose(() => { [parts.shell, parts.detail, parts.signs, parts.lit, parts.paving].forEach((g) => g.dispose()); walls.dispose(); }, [parts, walls]);
  return <group>
    <Squares side={16} geometry={parts.shell} material={walls} castShadow={!isPhone()} receiveShadow />
    <Near x={QUARTER.x} z={QUARTER.z} radius={isPhone() ? 66 : 84}><Details parts={parts} walls={walls} season={season} /></Near>
    <Discoveries />
  </group>;
}
