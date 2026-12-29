"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BoxGeometry, CanvasTexture, Color, type Group, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from "three";
import { merge, painted } from "./env-geom";
import { groundHeight, insideHall } from "./layout";
import { playerState } from "./player-state";
import { bodyFont, displayFont } from "./textures";
import { useCity, useFallbackSources } from "./visitor-counter";
import { type City, VISITOR_SIGN, visitsNote, WORDS } from "./visitor-count";
import { useDispose } from "./use-dispose";
import { isPhone } from "./quality";

/** The board in metres, and how far away it is still drawn (it reads from about 15 m; beyond this nobody can see it anyway). */
const W = 3.4, H = 2.2, POST = 1.1, SEEN_WITHIN = 70;
const PX = 768, PY = Math.round(PX * H / W);

const PAPER = "#f3e6c8";

function paint(c: CanvasRenderingContext2D, city: City) {
  const s = PY / 100, display = displayFont(), body = bodyFont();
  c.fillStyle = PAPER; c.fillRect(0, 0, PX, PY);
  c.strokeStyle = "#c9973f"; c.lineWidth = 6; c.strokeRect(10, 10, PX - 20, PY - 20);
  c.textAlign = "center"; c.textBaseline = "top";
  const row = (text: string, size: number, color: string, weight: number, y: number) => { c.font = `${weight} ${size * s}px ${weight >= 600 ? display : body}`; c.fillStyle = color; c.fillText(text, PX / 2, y * s); };
  row("Welcome", 15, "#194b48", 700, 6);
  row(`${WORDS.visits}  ${city.visits}`, 12, "#17232b", 700, 25);
  row(visitsNote(city), 5.5, "#5c6a72", 500, 39);
  row(`In the city now  ${city.people}`, 12, "#17232b", 700, 50);
  row(`${WORDS.cityNote}`, 5.5, "#5c6a72", 500, 64);
  row(`Museum ${city.museum}   ·   City ${city.city}   ·   Beach ${city.beach}`, 7, "#194b48", 600, 78);
}

/**
 * A board on a stone plinth just inside the estate gate, facing the avenue. One canvas, repainted only when a number changes;
 * one mesh of 14 triangles: the plinth borrows a plain corner of the canvas and darkens it to stone. Skipped while the visitor is far away or indoors.
 */
export function VisitorSign() {
  const city = useCity(), group = useRef<Group>(null);
  useFallbackSources();
  const rig = useMemo(() => {
    const canvas = document.createElement("canvas"); canvas.width = PX; canvas.height = PY;
    const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
    const plinth = painted(new BoxGeometry(.5, POST, .5).translate(0, POST / 2, 0), "#8c867a"), uv = plinth.attributes.uv, tone = plinth.attributes.color, paper = new Color(PAPER);
    for (let i = 0; i < uv.count; i++) { uv.setXY(i, 40 / PX, 1 - 40 / PY); tone.setXYZ(i, tone.getX(i) / paper.r, tone.getY(i) / paper.g, tone.getZ(i) / paper.b); }
    const geometry = merge([plinth, painted(new PlaneGeometry(W, H).translate(0, POST + H / 2 + .1, 0), "#ffffff")]);
    return { canvas, map, geometry, face: new MeshStandardMaterial({ map, vertexColors: true, roughness: .85 }) };
  }, []);
  // Repainted when a number changes, which is at most twice a second.
  useEffect(() => { paint(rig.canvas.getContext("2d")!, city); rig.map.needsUpdate = true; }, [city, rig]);
  useDispose(() => { rig.map.dispose(); rig.geometry.dispose(); rig.face.dispose(); }, [rig]);
  const { x, z, facing } = VISITOR_SIGN, y = useMemo(() => groundHeight(x, z), [x, z]);
  const clock = useRef(0);
  useFrame((_, delta) => {
    clock.current += delta;
    if (clock.current < .25 || !group.current) return;
    clock.current = 0;
    group.current.visible = Math.hypot(playerState.x - x, playerState.z - z) < SEEN_WITHIN && !insideHall(playerState.x, playerState.z, playerState.y);
  });
  return (
    <group ref={group} position={[x, y, z]} rotation={[0, facing, 0]}>
      <mesh geometry={rig.geometry} material={rig.face} castShadow={!isPhone()} />
    </group>
  );
}
