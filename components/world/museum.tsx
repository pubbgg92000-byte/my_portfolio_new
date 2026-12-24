"use client";

import { useMemo } from "react";
import { Mansion } from "./mansion";
import { Outdoors } from "./outdoors";
import { Fountain } from "./fountain";
import { EstateGate } from "./gate";
import { Builder } from "./mansion-build";
import { getMansionMaterials } from "./mansion-materials";
import { textTexture } from "./textures";
import { useDispose } from "./use-dispose";

/** Ticket pavilion in the mansion's own stone, with a green dome. */
function buildPavilion() {
  const B = new Builder(), stone = "#efe5cf", trim = "#ddd0b2", gold = "#d9b46a";
  B.box("stone", 0, .1, 0, 4.4, .2, 3.6, trim);
  B.box("stone", 0, .75, 0, 3.6, 1.1, 2.8, stone, 3); B.box("marble", 0, 1.35, .15, 3.9, .1, 3.3, "#f6f0e2");
  B.box("stone", 0, 2.1, -1.3, 3.6, 1.6, .2, stone, 3);
  B.box("card", 0, 2, -1.18, 3.2, 1.2, .02, "#1f5a4d");
  for (const x of [-1.7, 1.7]) for (const z of [-1.3, 1.3]) { B.column("stone", x, 1.4, z, .15, 1.6, "#fbf5e6", 12, .13); B.box("stone", x, 2.95, z, .42, .14, .42, trim); }
  B.box("stone", 0, 3.27, 0, 4.2, .5, 3.4, stone, 3); B.box("gold", 0, 3.55, 0, 4.36, .06, 3.56, gold); B.box("stone", 0, 3.66, 0, 4.5, .16, 3.7, trim);
  B.dome("green", 0, 0, 3.74, 1.5, 1.15, "#2f7565", 20, 6); B.column("gold", 0, 4.85, 0, .07, .5, gold, 8, .02);
  return B.build();
}

function TicketBooth({ onOpen }: { onOpen: () => void }) {
  const sign = useMemo(() => textTexture(768, 96, "#194b48", [["TICKETS · FREE ENTRY", 50, "#f3e6c8", 700, 6]]), []);
  const mats = getMansionMaterials();
  const parts = useMemo(() => Object.entries(buildPavilion()), []);
  useDispose(() => { parts.forEach(([, g]) => g.dispose()); sign.dispose(); }, [parts, sign]);
  return (
    <group position={[-20, 0, 13]} rotation-y={0.35}
      onClick={(event) => { event.stopPropagation(); onOpen(); }}
      onPointerOver={() => { document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { document.body.style.cursor = ""; }}>
      {parts.map(([k, g]) => <mesh key={k} geometry={g} material={mats[k] ?? mats.stone} />)}
      <mesh position={[0, 3.27, 1.72]}><planeGeometry args={[3.7, .46]} /><meshBasicMaterial map={sign} toneMapped={false} /></mesh>
    </group>
  );
}

export function Museum({ onTicket }: { onTicket: () => void }) {
  const directions = useMemo(() => textTexture(512,160,"#194b48",[
    ["↑   PORTFOLIO MANSION",38,"#fff9eb",700,2],
    ["Main entrance · Galleries 01–08",24,"#ffe2a6",500],
  ]), []);
  return (
    <group>
      {[230, 121, 62].map(z => <group key={z} position={[11.5,0,z]} rotation-y={-.28}>
        <mesh position-y={1.35}><boxGeometry args={[.16,2.7,.16]} /><meshStandardMaterial color="#bb8945" /></mesh>
        <mesh position-y={2.7}><boxGeometry args={[4.8,1.5,.15]} /><meshBasicMaterial map={directions} /></mesh>
      </group>)}
      <Mansion />
      <Outdoors><Fountain /><EstateGate /></Outdoors>
      <TicketBooth onOpen={onTicket} />
    </group>
  );
}
