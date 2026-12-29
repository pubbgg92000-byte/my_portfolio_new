"use client";

import { Shoppers, Visitors } from "./people";
import { OutsidePeople } from "./people-outside-view";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useSyncExternalStore } from "react";
import { type BufferGeometry, Matrix4, MeshStandardMaterial } from "three";
import { CatmullRomCurve3, type Group, Vector3 } from "three";
import { facingAlong } from "./motion";
import { Quarter } from "./quarter-view";
import { ContactShadows, type Shade } from "./contact-shadow";
import { BUS_STOP, CONTACT_BOOTH, LANDMARKS, LIGHTHOUSE, MAKER_STREET, POND } from "./layout";
import { BusStop } from "./bus-stop";
import { MakerStreet } from "./maker-street";
import { Model, type ModelName, Near } from "./model";
import { isPhone } from "./quality";
import { DeerHerd } from "./deer";
import { MarketHall } from "./market-hall";
import { OldCars } from "./old-cars-view";
import { canvasTexture, displayFont, releaseCanvas, textTexture } from "./textures";
import { FacadeBuildings } from "./env-buildings";
import { boxAt, merge, painted } from "./env-geom";
import { TreeField, type TreeSpot } from "./env-trees";
import { SeaLife } from "./sea-life-view";
import type { Season } from "./climate";
import { StreetLamps } from "./env-lamps";
import { seasonStore } from "./env-state";
import { useDispose } from "./use-dispose";
import { NatureDetails } from "./terrain";
import { ContactPier, ExperimentStands, JourneyWalk, Lighthouse, ProjectAvenue, SkillsGarden } from "./places";
import { roadPlanting } from "./env-roads";
import { Squares } from "./squares";
import { terraceFurniture } from "./terrace-furniture";

function Pavilion() {
  const sign = useMemo(() => textTexture(1024, 160, "#16222b", [["EXPERIMENTS PAVILION", 70, "#9fe3ff", 700, 10]]), []);
  return (
    <group position={[62, 0, -22]}>
      <mesh position-y={0.3} receiveShadow><cylinderGeometry args={[13, 13.5, 0.6, 48]} /><meshStandardMaterial color="#e2ddd2" /></mesh>
      <mesh position-y={5.6}><cylinderGeometry args={[10, 10, 10, 48, 1, true]} /><meshStandardMaterial color="#9cc6d6" metalness={0.5} roughness={0.1} transparent opacity={0.55} /></mesh>
      <mesh position-y={11.1} castShadow={!isPhone()}><cylinderGeometry args={[12, 11, 1, 48]} /><meshStandardMaterial color="#26323a" metalness={0.4} roughness={0.4} /></mesh>
      <mesh position={[0, 12.6, 0]} rotation-y={Math.PI / 4}><planeGeometry args={[14, 2.2]} /><meshBasicMaterial map={sign} toneMapped={false} side={2} /></mesh>
      {/* The stands and their six pictures (a draw each) are behind glass: nothing to read from the plaza, 80 m away. */}
      <Near x={62} z={-22} radius={55}><ExperimentStands /></Near>
    </group>
  );
}

type WildlifeRouteProps = { name: ModelName; points: [number, number][]; speed: number; height: number; phase?: number; facing?: number };

/** Ground animals follow calm closed loops and turn smoothly instead of standing like props. */
function WildlifeRoute({ name, points, speed, height, phase = 0, facing = 0 }: WildlifeRouteProps) {
  const root = useRef<Group>(null);
  const route = useMemo(() => new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, .04, z)), true, "centripetal"), [points]);
  const total = useMemo(() => route.getLength(), [route]);
  const point = useMemo(() => new Vector3(), []);
  const tangent = useMemo(() => new Vector3(), []);
  useFrame(({ clock }) => {
    if (!root.current) return;
    const t = (phase + clock.elapsedTime * speed / total) % 1;
    route.getPointAt(t, point);
    route.getTangentAt(t, tangent);
    root.current.position.copy(point);
    root.current.rotation.y = facingAlong(tangent.x, tangent.z, facing);
  });
  return <group ref={root}><Model name={name} height={height} timeScale={.8} shadows={!isPhone()} /></group>;
}

function Wildlife() {
  // Round the pond, at least 1.1 m clear of every tree trunk.
  const deerPath = useMemo(() => [[-90, -3.5], [-76, -1.5], [-62, -7.5], [-54, -20], [-56, -36], [-69, -47], [-85, -47], [-96, -37], [-99.5, -24], [-96, -10]] as [number, number][], []);
  const creaturePath = useMemo(() => [[-91, 50], [-83, 68], [-67, 72], [-58, 56], [-69, 43]] as [number, number][], []);
  // Phones load the animals later: they are heavy, and tiny on a small screen from far away.
  const reach = isPhone() ? .6 : 1;
  return <>
    <Near x={POND.x} z={POND.z} radius={90 * reach}><DeerHerd points={deerPath} /></Near>
    <Near x={-76} z={57} radius={85 * reach}><WildlifeRoute name="bird-monster" height={2.25} speed={.72} phase={.45} points={creaturePath} /></Near>
  </>;
}

/** Stone plinth with a small caption sign for outdoor exhibits. */
function Plinth({ x, z, width, depth, label }: { x: number; z: number; width: number; depth: number; label: string }) {
  const sign = useMemo(() => textTexture(512, 96, "#17232b", [[label, 40, "#f3e6c8", 700, 6]]), [label]);
  const stand = useMemo(() => merge([painted(boxAt(width, .4, depth, 0, .2, 0), "#e4ddcf"), painted(boxAt(.12, .8, .12, 0, .4, depth / 2 + .75), "#2c3438")]), [width, depth]);
  useDispose(() => { sign.dispose(); stand.dispose(); }, [sign, stand]);
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={stand} receiveShadow><meshStandardMaterial vertexColors /></mesh>
      <mesh position={[0, 0.85, depth / 2 + 0.6]} rotation-x={-0.35}><planeGeometry args={[3.2, 0.6]} /><meshBasicMaterial map={sign} toneMapped={false} /></mesh>
    </group>
  );
}

function Helipad({ x, z }: { x: number; z: number }) {
  // The ring and the letter are painted on, so the pad is one mesh.
  const mark = useMemo(() => {
    const px = 512 / 14, map = canvasTexture({
      width: 512, height: 512, background: "#3c444a",
      draw: (c) => {
        c.strokeStyle = "#f2c46d"; c.lineWidth = .4 * px; c.beginPath(); c.arc(256, 256, 6.4 * px, 0, Math.PI * 2); c.stroke();
        c.fillStyle = "#f3efe2"; c.font = `700 ${4.2 * px}px ${displayFont()}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("H", 256, 262);
      },
    });
    releaseCanvas(map);
    return map;
  }, []);
  useDispose(() => mark.dispose(), [mark]);
  return <mesh position={[x, 0.07, z]} rotation-x={-Math.PI / 2} receiveShadow><circleGeometry args={[7, 40]} /><meshStandardMaterial map={mark} roughness={0.9} /></mesh>;
}

/** Whether the visitor has asked for less motion. */
const stillness = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Soft patches under the two aircraft on a phone, in place of cast shadows. */
const AIRCRAFT_SHADES: Shade[] = [{ x: 73, y: .04, z: 49, w: 2.8, d: 9, rotY: -.6 }, { x: 92, y: .37, z: 52, w: 3.2, d: 5, rotY: 2.4 }];

/** Outdoor exhibits: every model sits on the ground at its menu location. */
function Exhibits() {
  // A cast shadow draws an aircraft three times over: its parts, the stand-in that throws the shadow, and the shadow itself.
  const phone = useMemo(isPhone, []);
  return (
    <>
      {/* On a phone the aircraft are under twenty pixels high from any further off. */}
      <Near x={82} z={50} radius={phone ? 84 : 110}>
        <Helipad x={73} z={49} />
        <Model name="helicopter" animation={false} spin={stillness() ? 0 : 1.6} position={[73, 0.08, 49]} rotation-y={-0.6} shadows={!phone} />
        <Plinth x={92} z={52} width={12} depth={10} label="VINTAGE PLANE" />
        <Model name="plane" length={9} animation={false} spin={stillness() ? 0 : 7} position={[92, 0.4, 52]} rotation-y={2.4} shadows={!phone} />
        {phone && <ContactShadows items={AIRCRAFT_SHADES} />}
      </Near>
      <Near x={-76} z={57} radius={90}>
        <Plinth x={-76} z={57} width={7} depth={6} label="SCULPTURE" />
        <Model name="bird-monster" height={3.2} position={[-76, 0.4, 57]} rotation-y={0.5} />
      </Near>
      <Near x={74} z={-86} radius={110}>
        <Model name="museum" length={16} position={[62, 0.02, -86]} rotation-y={0.3 + Math.PI} />
      </Near>
      {/* Small, many-part buildings: loaded later than the gallery house beside them. */}
      <Near x={90} z={-80} radius={82}>
        <Plinth x={87} z={-85} width={14} depth={13} label="LOFT STUDY" />
        <Model name="loft-16" length={12} position={[87, 0.4, -85]} rotation-y={-0.4} />
        <Model name="loft-15" length={11} position={[104, 0.05, -72]} rotation-y={.45} />
        <Model name="art-poplars" height={8} position={[48, 0.02, -77]} rotation-y={-.25} />
      </Near>
    </>
  );
}

export function City() {
  const season = useSyncExternalStore(seasonStore.subscribe, seasonStore.snapshot, () => "summer" as Season);
  return (
    <group>
      <FacadeBuildings />
      <StreetFurniture season={season} />
      <StreetLamps />
      <NatureDetails />
      <Exhibits />
      <OldCars />
      <Near x={0} z={133} radius={170}><ProjectAvenue /></Near>
      <Near x={55} z={MAKER_STREET.z} radius={120}><MakerStreet season={season} /><Shoppers /></Near>
      <Quarter season={season} />
      <SkillsGarden />
      <JourneyWalk />
      <Near x={CONTACT_BOOTH.x} z={CONTACT_BOOTH.z} radius={120}><ContactPier /></Near>
      <Near x={BUS_STOP.x} z={BUS_STOP.z} radius={75}><BusStop /></Near>
      <Near x={LIGHTHOUSE.x} z={LIGHTHOUSE.z} radius={170}><Lighthouse /></Near>
      {/* West landmarks. Each tower is a draw per material (six), and Near keeps what it has shown until 1.2 radii: a radius
          of 120 stops short of the plaza, the gate and the avenue, where the frame is full already. */}
      <Near x={-162} z={10} radius={isPhone() ? 105 : 120}>
        <MarketHall />
        <Model name="office" length={LANDMARKS.office.length} position={[LANDMARKS.office.x, 0, LANDMARKS.office.z]} rotation-y={LANDMARKS.office.rotation} />
      </Near>
      {/* East landmarks. */}
      <Near x={162} z={8} radius={isPhone() ? 105 : 120}>
        <Model name="tower-building" height={LANDMARKS.tower.height} position={[LANDMARKS.tower.x, 0, LANDMARKS.tower.z]} rotation-y={LANDMARKS.tower.rotation} />
        <Model name="simple-building" height={LANDMARKS.simple.height} position={[LANDMARKS.simple.x, 0, LANDMARKS.simple.z]} rotation-y={LANDMARKS.simple.rotation} />
      </Near>
      <Near x={62} z={-22} radius={85} indoors={30}><Pavilion /></Near>
      <Visitors />
      <OutsidePeople />
    <SeaLife />
      <Wildlife />
    </group>
  );
}

/** Benches and stone planters beside the avenue: merged into one mesh, planted with real shrubs (no per-item meshes). */
function StreetFurniture({ season }: { season: Season }) {
  const winter = season === "winter";
  const { furniture, low, spots } = useMemo(() => {
    const phone = isPhone();
    const wood: BufferGeometry[] = [], metal: BufferGeometry[] = [], stone: BufferGeometry[] = [], soil: BufferGeometry[] = [], spots: TreeSpot[] = [];
    const place = (g: BufferGeometry, side: number, z: number) => { g.applyMatrix4(new Matrix4().makeRotationY(side * Math.PI / 2)); g.translate(side * 12, 0, z); return g; };
    for (const side of [-1, 1]) for (const z of [72, 88, 138, 160, 182, 204, 244]) {
      for (const v of [0, .25, .5]) wood.push(place(boxAt(2.6, .1, .2, 0, .52, v), side, z));
      for (const v of [.95, 1.2]) wood.push(place(boxAt(2.6, .16, .08, 0, v, .55), side, z));
      for (const x of [-1, 1]) metal.push(place(boxAt(.1, .55, .45, x, .28, .3), side, z), place(boxAt(.08, .85, .08, x, .95, .55), side, z));
      stone.push(place(boxAt(3.2, .7, 1.9, 4, .35, 0), side, z), place(boxAt(3.4, .1, 2.1, 4, .74, 0), side, z));
      soil.push(place(boxAt(2.9, .06, 1.6, 4, .79, 0), side, z));
      for (let k = 0; k < 4; k++) { const lx = 4 + (k % 2 ? .75 : -.75), lz = k < 2 ? -.4 : .4; spots.push({ x: side * 12 + side * lz, z: z - side * lx, s: .6 + (k % 3) * .08, kind: "shrub", rot: k, y: .8 }); }
    }
    spots.push(...roadPlanting());
    return { furniture: merge([painted(merge(wood), "#a8703f"), painted(merge(metal), "#2b3a3d"), painted(merge(stone), "#ddd3c0"), painted(merge(soil), "#4a3a2c"), ...terraceFurniture(phone, winter, phone ? "tall" : undefined)]), low: phone ? merge(terraceFurniture(phone, winter, "low")) : null, spots };
  }, [winter]);
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: .85 }), []);
  useDispose(() => { furniture.dispose(); low?.dispose(); material.dispose(); }, [furniture, low, material]);
  return <>
    <Squares geometry={furniture} small={low} material={material} castShadow={!isPhone()} receiveShadow />
    <TreeField spots={spots} season={season} shadows={false} />
  </>;
}
