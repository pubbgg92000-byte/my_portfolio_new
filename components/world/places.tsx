"use client";

import { Batch } from "./batch";
import { boothInterior } from "./booth-interior";
import { type ThreeEvent, useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { type BufferGeometry, CanvasTexture, Color, CylinderGeometry, type Group, InstancedMesh, MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace, TorusGeometry } from "three";
import { type Experiment, experiments, projects } from "@/content/projects/projects";
import { profile } from "@/content/profile";
import { merge } from "./env-geom";
import { useWorldMaterial } from "./env-materials";
import { HILLTOP, SUMMIT } from "./hills";
import { WARDROBE } from "./wardrobe";
import { CONTACT_BOOTH, JOURNEY, LIGHTHOUSE, PROJECT_SLOTS, projectSpot, SHOPS, shopSpot, SKILLS } from "./layout";
import { FRAMES, PEDESTALS } from "./mansion-derive";
import { GUIDES } from "./mansion-guide";
import { museumObject, type ObjectKey } from "./mansion-objects";
import { floorY } from "./mansion-rooms";
import { Near } from "./model";
import { type AtlasCell, type AtlasLayout, atlasPanel, coverPicture, fitText, signPicture, usePictureAtlas } from "./picture-atlas";
import { bodyFont, displayFont, textTexture } from "./textures";
import { useDispose } from "./use-dispose";
import { glowing, glowRef } from "./glow";
import { isPhone } from "./quality";

const WHITE = new Color("#ffffff");

export type WorldPanel =
  | { kind: "project" | "experiment"; slug: string }
  | { kind: "skill" | "journey"; index: number }
  | { kind: "object"; object: ObjectKey }
  | { kind: "contact" }
  | { kind: "guestbook" }
  /** Opens the wardrobe beside the character instead of a details panel. */
  | { kind: "wardrobe" }
  /** A floor guide: opens the places list instead of a details panel. */
  | { kind: "guide" }
  /** The list of all projects and experiments. */
  | { kind: "directory" }
  /** The free camera above the island. */
  | { kind: "flight" };
/** In-world clicks open HUD panels through a window event, so scene code needs no React plumbing. */
export const openWorldPanel = (detail: WorldPanel) => window.dispatchEvent(new CustomEvent<WorldPanel>("world:panel", { detail }));

const clickable = (open: () => void) => ({
  onClick: (event: ThreeEvent<MouseEvent>) => { event.stopPropagation(); open(); },
  onPointerOver: (event: ThreeEvent<PointerEvent>) => { event.stopPropagation(); document.body.style.cursor = "pointer"; },
  onPointerOut: () => { document.body.style.cursor = ""; },
});

export const clickToOpen = clickable;

/** The garden pavilion has room for eight stands. Everything else hangs in the mansion galleries. */
const PAVILION = ["snowdesk", "openflow", "nexadesk", "interview-coach", "3d-animal-world", "forest-life", "mood-clock", "studioflow"]
  .flatMap((slug) => experiments.find((e) => e.slug === slug) ?? []);

/** The machines in the games room of the Lantern Quarter, in the order of quarter-build.ts. */
export const QUARTER_GAMES = ["3d-animal-world", "forest-life", "mood-clock", "interview-coach"] as const;
const GAME_SPOTS = [[-70.9, 134.3], [-69.6, 134.2], [-67.4, 134.2], [-66.4, 135.2]];

/** Everything in the world with a details panel, used for the "Press E" proximity prompt. */
const AIRCRAFT = [{ x: 73, z: 49, reach: 13 }, { x: 92, z: 52, reach: 9 }];
export const INTERACTABLES: { /** Offered in this room only, so never through a wall. */ room?: string; upper?: boolean; /** Floor height in metres (prefer this over `upper`). */ floor?: number; x: number; z: number; label: string; panel: WorldPanel; /** Prompt distance in metres (default 9). */ reach?: number; /** Size of the ring of light on the floor (default 1). */ ring?: number }[] = [
  ...PEDESTALS.map((p) => ({ floor: p.y, x: p.x, z: p.z, reach: 2.8, label: `Look at ${museumObject(p.object).title.toLowerCase()} · ${museumObject(p.object).theme}`, panel: { kind: "object" as const, object: p.object } })),
  ...PROJECT_SLOTS.flatMap((slot, i) => projects[i] ? [{ floor: 0, ...projectSpot(slot), reach: 7, label: `Read ${projects[i].title} case study`, panel: { kind: "project" as const, slug: projects[i].slug } }] : []),
  ...SHOPS.flatMap((shop, i) => experiments[i] ? [{ floor: 0, ...shopSpot(shop), reach: 6, label: `Open ${experiments[i].title}`, panel: { kind: "experiment" as const, slug: experiments[i].slug } }] : []),
  ...QUARTER_GAMES.flatMap((slug, i) => { const e = experiments.find((q) => q.slug === slug); return e ? [{ floor: 0, x: GAME_SPOTS[i][0], z: GAME_SPOTS[i][1], reach: 1.1, ring: .5, label: `Open ${e.title}`, panel: { kind: "experiment" as const, slug } }] : []; }),
  { floor: 0, x: -71, z: 150.3, reach: 2.6, ring: .6, label: "See the Mood Clock", panel: { kind: "experiment", slug: "mood-clock" } },
  ...[[-60.4, 180.1], [-56.4, 180.1], [-60.8, 182.7], [-56.4, 185.2], [-60.4, 185.2]].map(([x, z], i) => ({ floor: 0, x, z, reach: 1.6, ring: .55, label: `Browse ${profile.skillGroups[i].title} skills`, panel: { kind: "skill" as const, index: i } })),
  { floor: 0, x: -66.5, z: 200.4, reach: 2.6, label: "See all the work in the film", panel: { kind: "directory" } },
  ...SKILLS.pillars.map((p, i) => ({ floor: 0, x: p.x, z: p.z, ring: 1.9, label: `See ${profile.skillGroups[i].title} skills & proof`, panel: { kind: "skill" as const, index: i } })),
  ...JOURNEY.stops.map((x, i) => ({ floor: 0, x, z: JOURNEY.z + 3, label: `Read ${profile.journey[i].period}: ${profile.journey[i].title}`, panel: { kind: "journey" as const, index: i } })),
  { floor: SUMMIT.y, x: HILLTOP.telescope.x, z: HILLTOP.telescope.z, reach: 3.2, label: "See all the work on the island", panel: { kind: "directory" } },
  ...AIRCRAFT.map(({ x, z, reach }) => ({ floor: 0, x, z, reach, label: "See the island from the air", panel: { kind: "flight" as const } })),
  { floor: WARDROBE.floor, room: "master", x: WARDROBE.view[0], z: WARDROBE.view[1], reach: 2, label: "Change clothes", panel: { kind: "wardrobe" } },
  { floor: 0.4, x: CONTACT_BOOTH.x, z: CONTACT_BOOTH.z - 5, label: "Contact Arvind", panel: { kind: "contact" } },
  ...GUIDES.map((f) => ({ floor: floorY(f.floor), x: f.view[0], z: f.view[1], reach: 3, label: "Choose a room to visit", panel: { kind: "guide" as const } })),
  // Mansion exhibits: the prompt point is the viewing spot in front of each work, derived from the room registry.
  ...FRAMES.flatMap((f): { room: string; upper: boolean; floor: number; x: number; z: number; label: string; panel: WorldPanel }[] => {
    const e = f.exhibit;
    const at = { x: f.view[0], z: f.view[1], upper: f.floor > 0, floor: floorY(f.floor), room: f.room };
    if (e.kind === "project") { const p = projects.find((q) => q.slug === e.slug); return p ? [{ ...at, label: `Read ${p.title} case study`, panel: { kind: "project" as const, slug: e.slug } }] : []; }
    if (e.kind === "experiment") { const p = experiments.find((q) => q.slug === e.slug); return p ? [{ ...at, label: `View experiment: ${p.title}`, panel: { kind: "experiment" as const, slug: e.slug } }] : []; }
    if (e.kind === "skill") return [{ ...at, label: `See ${profile.skillGroups[e.index].title} skills & proof`, panel: { kind: "skill" as const, index: e.index } }];
    if (e.kind === "journey") return [{ ...at, label: `Read ${profile.journey[e.index].period}: ${profile.journey[e.index].title}`, panel: { kind: "journey" as const, index: e.index } }];
    if (e.kind === "guestbook") return [{ ...at, label: "Sign the guestbook", panel: { kind: "guestbook" as const } }];
    if (e.kind === "contact") return [{ ...at, label: "About Arvind & contact", panel: { kind: "contact" as const } }];
    return [];
  }),
  ...PAVILION.map((e, i) => {
    const angle = (i / PAVILION.length) * Math.PI * 2;
    return { floor: 0, x: 62 + Math.sin(angle) * 11, z: -22 + Math.cos(angle) * 11, label: `View experiment: ${e.title}`, panel: { kind: "experiment" as const, slug: e.slug } };
  }),
];

const INK = "#17232b";
const CREAM = "#f3e6c8";

/* ---------- Project Avenue: one display per project along the main avenue ---------- */

/** Cell: a 16:9 picture (1024 x 576) above a label (1024 x 300). */
const BOARD: AtlasLayout = { width: 1024, height: 876, columns: 2, count: PROJECT_SLOTS.length };
const BOARDS: AtlasCell[] = projects.slice(0, PROJECT_SLOTS.length).map((project) => ({
  src: project.image ? signPicture(project.image.src) : undefined,
  draw: (g, picture) => {
    g.fillStyle = INK; g.fillRect(0, 0, BOARD.width, BOARD.height);
    if (picture) coverPicture(g, picture, 0, 0, 1024, 576);
    g.textAlign = "left"; g.textBaseline = "alphabetic";
    g.fillStyle = CREAM; fitText(g, project.title, 44, 672, 936, 82, 700, displayFont());
    g.fillStyle = "#f0c274"; fitText(g, project.technologies.slice(0, 4).join("  ·  "), 44, 740, 936, 42, 600, bodyFont());
    g.fillStyle = "#c3ced3"; fitText(g, `${project.category.split(" / ").pop()} · ${project.year}`, 44, 806, 936, 38, 500, bodyFont());
  },
}));
const BOARD_WIDTH = 7.6, BOARD_HEIGHT = BOARD_WIDTH * BOARD.height / BOARD.width;

const kioskProps = (index: number) => {
  const slot = PROJECT_SLOTS[index];
  return { position: [slot.x, 0, slot.z] as [number, number, number], "rotation-y": slot.x < 0 ? Math.PI / 2 + 0.6 : -Math.PI / 2 - 0.6 };
};

/** Base, posts and frame of every display, drawn together. */
function KioskFrames() {
  return <Batch>{BOARDS.map((_, index) => (
    <group key={index} {...kioskProps(index)}>
      <mesh position-y={0.15} castShadow receiveShadow><boxGeometry args={[8.4, 0.3, 2]} /><meshStandardMaterial color="#e4ddcf" /></mesh>
      <mesh position={[0, .6 + BOARD_HEIGHT / 2, 0]} castShadow receiveShadow><boxGeometry args={[BOARD_WIDTH + .3, BOARD_HEIGHT + .3, 0.24]} /><meshStandardMaterial color="#2c3438" /></mesh>
      <mesh position={[0, .86 + BOARD_HEIGHT, 0.1]}><boxGeometry args={[BOARD_WIDTH + .5, 0.16, 0.5]} /><meshBasicMaterial color="#f2c46d" toneMapped={false} /></mesh>
    </group>
  ))}</Batch>;
}

const boardClick = clickable(() => undefined);
/** All pictures and labels in one draw call: they share one texture. */
export function ProjectAvenue() {
  const atlas = usePictureAtlas(BOARDS, BOARD);
  const geometry = useMemo(() => {
    const panels = BOARDS.map((_, i) => {
      const { position: [x, , z], "rotation-y": turn } = kioskProps(i);
      return atlasPanel(BOARD_WIDTH, BOARD_HEIGHT, BOARD, i, [0, 0, BOARD.width, BOARD.height]).translate(0, .6 + BOARD_HEIGHT / 2, .14).rotateY(turn).translate(x, 0, z);
    });
    return merge(panels);
  }, []);
  useDispose(() => geometry.dispose(), [geometry]);
  const open = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    const i = PROJECT_SLOTS.findIndex((s) => Math.hypot(s.x - event.point.x, s.z - event.point.z) < 5);
    if (projects[i]) openWorldPanel({ kind: "project", slug: projects[i].slug });
  };
  return <>
    <KioskFrames />
    <mesh geometry={geometry} onClick={open} onPointerOver={boardClick.onPointerOver} onPointerOut={boardClick.onPointerOut}><meshBasicMaterial map={atlas} toneMapped={false} /></mesh>
  </>;
}

/* ---------- Skills Garden: one glowing pillar per skill group behind the museum ---------- */

/** Size of one skills board in the shared picture, in pixels. */
const SKILL_BOARD = { width: 640, height: 420 };
/** All pillars together: one draw call for the stone, one for the rings and one for the boards. The whole garden shows through the house from the front hall. */
function SkillPillars() {
  const kit = useMemo(() => {
    const { width, height } = SKILL_BOARD, n = profile.skillGroups.length, canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height * n;
    const context = canvas.getContext("2d")!, d = new Object3D(), panels: BufferGeometry[] = [];
    const stone = new InstancedMesh(new CylinderGeometry(.7, .9, 4.4, 6), new MeshStandardMaterial({ color: "#efeae0" }), n);
    // The colour of each ring carries its brightness, so that every one can pulse in its own time.
    const glow = new MeshStandardMaterial({ color: "#9fe3ff", emissive: "#5fd0ff", emissiveIntensity: 1 });
    glow.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;"); };
    glow.customProgramCacheKey = () => "skill-ring";
    glowing(glow);
    const rings = new InstancedMesh(new TorusGeometry(.95, .12, 10, 32), glow, n);
    profile.skillGroups.forEach((group, i) => {
      const { x, z, rotation } = SKILLS.pillars[i];
      const text = textTexture(width, height, INK, [[group.title.toUpperCase(), 64, CREAM, 700, 6], ...group.items.map((item) => [item, 30, "#d5dee2", 500] as [string, number, string, number])]);
      context.drawImage(text.image as HTMLCanvasElement, 0, i * height); text.dispose();
      const panel = new PlaneGeometry(4.4, 2.9), uv = panel.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / n);
      panels.push(panel.translate(0, 3, .95).rotateY(rotation).translate(x, 0, z));
      d.rotation.set(0, rotation, 0);
      d.position.set(x, 2.2, z); d.updateMatrix(); stone.setMatrixAt(i, d.matrix);
      d.position.set(x, 4.55, z); d.updateMatrix(); rings.setMatrixAt(i, d.matrix); rings.setColorAt(i, WHITE);
    });
    stone.castShadow = !isPhone();
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
    return { stone, rings, boards: merge(panels), map };
  }, []);
  useDispose(() => {
    for (const mesh of [kit.stone, kit.rings]) { mesh.geometry.dispose(); (mesh.material as MeshStandardMaterial).dispose(); mesh.dispose(); }
    kit.boards.dispose(); kit.map.dispose();
  }, [kit]);
  const shade = useMemo(() => new Color(), []);
  useFrame(({ clock }) => {
    for (let i = 0; i < kit.rings.count; i++) kit.rings.setColorAt(i, shade.setScalar(.6 + Math.sin(clock.elapsedTime * 2 + i) * .4));
    kit.rings.instanceColor!.needsUpdate = true;
  });
  const open = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    const far = SKILLS.pillars.map(({ x, z }) => Math.hypot(x - event.point.x, z - event.point.z));
    openWorldPanel({ kind: "skill", index: far.indexOf(Math.min(...far)) });
  };
  return (
    <group onClick={open} onPointerOver={boardClick.onPointerOver} onPointerOut={boardClick.onPointerOut}>
      <primitive object={kit.stone} />
      <primitive object={kit.rings} />
      <mesh geometry={kit.boards}><meshBasicMaterial map={kit.map} toneMapped={false} /></mesh>
    </group>
  );
}

export function SkillsGarden() {
  const sign = useMemo(() => textTexture(1024, 160, INK, [["SKILLS GARDEN", 76, CREAM, 700, 12]]), []);
  const paving = useWorldMaterial("concrete_pavers", { scale: .5, vary: .16, wet: .8, gain: 2.4, color: "#efe2cb" });
  return (
    <Near x={SKILLS.x} z={SKILLS.z} radius={100}>
      <group>
        <mesh rotation-x={-Math.PI / 2} position={[SKILLS.x, 0.05, SKILLS.z]} receiveShadow><circleGeometry args={[SKILLS.radius + 5, 48]} /><primitive object={paving} attach="material" /></mesh>
        <mesh position={[SKILLS.x, 0.45, SKILLS.z + 10]} rotation-x={-0.5}><boxGeometry args={[6, 1, 0.3]} /><meshStandardMaterial color={INK} /></mesh>
        <mesh position={[SKILLS.x, 0.47, SKILLS.z + 10.17]} rotation-x={-0.5}><planeGeometry args={[5.7, 0.89]} /><meshBasicMaterial map={sign} toneMapped={false} /></mesh>
        <SkillPillars />
      </group>
    </Near>
  );
}

/* ---------- Journey Walk: career milestones along a lantern-lit path ---------- */

function Milestone({ index }: { index: number }) {
  const step = profile.journey[index];
  const lantern = useRef<Group>(null);
  const board = useMemo(() => textTexture(640, 380, "#f4ecdc", [
    [step.period, 40, "#c4492f", 700, 4],
    [step.title, 52, INK, 700],
    [step.detail.length > 46 ? `${step.detail.slice(0, 46)}…` : step.detail, 26, "#4a5358", 500],
  ]), [step]);
  useFrame(({ clock }) => {
    if (lantern.current) lantern.current.position.y = 4.2 + Math.sin(clock.elapsedTime * 1.4 + index) * 0.12;
  });
  return (
    <group position={[JOURNEY.stops[index], 0, JOURNEY.z]} {...clickable(() => openWorldPanel({ kind: "journey", index }))}>
      <mesh position-y={2} castShadow><boxGeometry args={[6.4, 4, 0.3]} /><meshStandardMaterial color="#6d5038" /></mesh>
      <mesh position={[0, 2.1, 0.16]}><planeGeometry args={[6, 3.55]} /><meshBasicMaterial map={board} toneMapped={false} /></mesh>
      <group ref={lantern} position={[3.6, 4.2, 0.4]}>
        <mesh><sphereGeometry args={[0.32, 14, 10]} /><meshStandardMaterial ref={glowRef} color="#fff2cf" emissive="#ffc861" emissiveIntensity={1.2} /></mesh>
      </group>
      <mesh position={[3.6, 2.2, 0.4]}><cylinderGeometry args={[0.06, 0.08, 4, 8]} /><meshStandardMaterial color="#2c3438" /></mesh>
    </group>
  );
}

export function JourneyWalk() {
  const first = JOURNEY.stops[0];
  const last = JOURNEY.stops[JOURNEY.stops.length - 1];
  const sign = useMemo(() => textTexture(1024, 160, INK, [["JOURNEY WALK →", 76, CREAM, 700, 10]]), []);
  return (
    <Near x={(first + last) / 2} z={JOURNEY.z} radius={110}>
      <group>
        <mesh rotation-x={-Math.PI / 2} position={[(first + last) / 2, 0.05, JOURNEY.z + 4]} receiveShadow>
          <planeGeometry args={[last - first + 14, 3.2]} /><meshStandardMaterial color="#d9c99e" />
        </mesh>
        <mesh position={[first - 8, 1.3, JOURNEY.z + 4]} rotation-y={Math.PI / 2}><planeGeometry args={[6, 0.95]} /><meshBasicMaterial map={sign} toneMapped={false} side={2} /></mesh>
        {profile.journey.map((step, i) => <Milestone key={step.period} index={i} />)}
      </group>
    </Near>
  );
}

/* ---------- Contact Pier: booth at the end of the pier ---------- */

export function ContactPier() {
  const sign = useMemo(() => textTexture(1024, 300, "#c4492f", [
    ["LET’S BUILD SOMETHING", 72, "#fff6e8", 700, 6],
    [profile.email, 40, "#ffe2c4", 600],
  ]), []);
  const inside = useMemo(boothInterior, []);
  useDispose(() => { inside.dispose(); }, [inside]);
  return (
    <group position={[CONTACT_BOOTH.x, 0.4, CONTACT_BOOTH.z]} rotation-y={Math.PI} {...clickable(() => openWorldPanel({ kind: "contact" }))}>
      <Batch>
        {/* A shell, open at the window, round what boothInterior() puts inside. */}
        <mesh position={[0, 1.3, -1.16]} castShadow><boxGeometry args={[4.6, 2.6, .08]} /><meshStandardMaterial color="#245549" /></mesh>
        {[-2.26, 2.26].map((x) => <mesh key={`side${x}`} position={[x, 1.3, -.2]} castShadow><boxGeometry args={[.08, 2.6, 2]} /><meshStandardMaterial color="#245549" /></mesh>)}
        <mesh position={[0, 2.59, -.2]} castShadow><boxGeometry args={[4.6, .06, 2]} /><meshStandardMaterial color="#245549" /></mesh>
        <mesh position={[0, .55, .765]} castShadow><boxGeometry args={[4.6, 1.1, .07]} /><meshStandardMaterial color="#245549" /></mesh>
        {/* The back, which boats and anybody at the end of the pier see: boards, a door and the plain rear of the sign. */}
        {Array.from({ length: 8 }, (_, i) => <mesh key={`board${i}`} position={[0, .2 + i * .33, -1.23]}><boxGeometry args={[4.66, .3, .06]} /><meshStandardMaterial color={i % 2 ? "#2f6d62" : "#2a6258"} /></mesh>)}
        <mesh position={[1.2, 1.02, -1.29]}><boxGeometry args={[.95, 2.04, .06]} /><meshStandardMaterial color="#8a5a35" /></mesh>
        <mesh position={[1.52, 1, -1.34]}><boxGeometry args={[.07, .2, .06]} /><meshStandardMaterial color="#d9b25c" /></mesh>
        <mesh position={[0, 4.3, -.36]}><boxGeometry args={[5.4, 1.6, .08]} /><meshStandardMaterial color="#8a3524" /></mesh>
        {[-.5, .5].map((y) => <mesh key={`rail${y}`} position={[0, 4.3 + y, -.44]}><boxGeometry args={[5.2, .1, .08]} /><meshStandardMaterial color="#2c3438" /></mesh>)}
        {[-1.9, -.95, 0, .95, 1.9].map((x) => <mesh key={x} position={[x, .55, .83]}><boxGeometry args={[.86, .95, .08]} /><meshStandardMaterial color="#2f6d62" /></mesh>)}
        <mesh position={[0, 1.12, 1.02]} castShadow><boxGeometry args={[4.9, .1, .6]} /><meshStandardMaterial color="#8a5a35" /></mesh>
        {[-2.2, 2.2].map((x) => <mesh key={`post${x}`} position={[x, 1.85, .85]}><boxGeometry args={[.16, 1.5, .16]} /><meshStandardMaterial color="#8a5a35" /></mesh>)}
        {Array.from({ length: 9 }, (_, i) => <mesh key={`cloth${i}`} position={[-2.4 + i * .6, 2.78, .35]} rotation-x={0.15} castShadow><boxGeometry args={[.6, 0.12, 3.2]} /><meshStandardMaterial color={i % 2 ? "#fbf3e2" : "#c4492f"} /></mesh>)}
      </Batch>
      <mesh geometry={inside}><meshBasicMaterial vertexColors /></mesh>
      <mesh position={[0, 4.3, -0.3]}><planeGeometry args={[5.4, 1.6]} /><meshBasicMaterial map={sign} toneMapped={false} /></mesh>
      {[-2.6, 2.6].map((x) => <mesh key={x} position={[x, 3.7, -0.3]}><boxGeometry args={[0.14, 2.2, 0.14]} /><meshStandardMaterial color="#2c3438" /></mesh>)}
    </group>
  );
}

/* ---------- Lighthouse Point: striped tower with a rotating beam ---------- */

export function Lighthouse() {
  const beam = useRef<Group>(null);
  useFrame((_, delta) => { if (beam.current) beam.current.rotation.y += delta * 0.8; });
  return (
    <group position={[LIGHTHOUSE.x, 0, LIGHTHOUSE.z]}>
      <Batch>
      <mesh position-y={0.4} receiveShadow><cylinderGeometry args={[5, 5.4, 0.8, 32]} /><meshStandardMaterial color="#cfc6b4" /></mesh>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} position-y={0.8 + i * 3.3 + 1.65} castShadow>
          <cylinderGeometry args={[2.9 - (i + 1) * 0.16, 2.9 - i * 0.16, 3.3, 24]} />
          <meshStandardMaterial color={i % 2 ? "#f4f1ea" : "#c4492f"} />
        </mesh>
      ))}
      <mesh position-y={21.1}><cylinderGeometry args={[2.6, 2.6, 0.4, 24]} /><meshStandardMaterial color="#2c3438" /></mesh>
      <mesh position-y={22.6}><cylinderGeometry args={[1.5, 1.5, 2.6, 16]} /><meshStandardMaterial color="#cfe9f3" transparent opacity={0.45} /></mesh>
      <mesh position-y={24.6}><coneGeometry args={[1.9, 1.6, 16]} /><meshStandardMaterial color="#2c3438" /></mesh>
      </Batch>
      <mesh position-y={22.6}><sphereGeometry args={[0.7, 16, 12]} /><meshBasicMaterial ref={glowRef} color="#fff3c4" toneMapped={false} /></mesh>
      <group ref={beam} position-y={22.6}>
        <mesh position={[0, 0, 14]} rotation-x={-Math.PI / 2}><coneGeometry args={[3.2, 28, 20, 1, true]} /><meshBasicMaterial color="#fff6d6" transparent opacity={0.16} depthWrite={false} toneMapped={false} /></mesh>
      </group>
    </group>
  );
}

/* ---------- Experiments inside the pavilion ---------- */

export function ExperimentStands() {
  return <Batch>{PAVILION.map((experiment, i) => {
    const angle = (i / PAVILION.length) * Math.PI * 2;
    return <ExperimentStand key={experiment.slug} experiment={experiment} x={Math.sin(angle) * 6.4} z={Math.cos(angle) * 6.4} rotation={angle} />;
  })}</Batch>;
}

function ExperimentStand({ experiment, x, z, rotation }: { experiment: Experiment; x: number; z: number; rotation: number }) {
  const screen = useMemo(() => textTexture(512, 320, "#102029", [
    [experiment.title.toUpperCase(), 44, "#9fe3ff", 700, 2],
    [experiment.category, 26, "#b9c6cc", 500],
    [experiment.technologies.slice(0, 3).join(" · "), 24, "#e0b46a", 600],
  ]), [experiment]);
  return (
    <group position={[x, 0.6, z]} rotation-y={rotation} {...clickable(() => openWorldPanel({ kind: "experiment", slug: experiment.slug }))}>
      <mesh position-y={0.55}><boxGeometry args={[0.5, 1.1, 0.5]} /><meshStandardMaterial color="#26323a" /></mesh>
      <mesh position={[0, 1.55, 0]} rotation-x={-0.25}><boxGeometry args={[2.2, 1.4, 0.08]} /><meshStandardMaterial color="#26323a" /></mesh>
      <mesh position={[0, 1.55, 0.05]} rotation-x={-0.25}><planeGeometry args={[2.05, 1.28]} /><meshBasicMaterial map={screen} toneMapped={false} /></mesh>
    </group>
  );
}
