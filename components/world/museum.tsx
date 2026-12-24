"use client";

import { useMemo } from "react";
import { Mansion } from "./mansion";
import { Outdoors } from "./outdoors";
import { Fountain } from "./fountain";
import { textTexture } from "./textures";

function TicketBooth({ onOpen }: { onOpen: () => void }) {
  const sign = useMemo(() => textTexture(512, 192, "#c4492f", [["ART TICKETS", 64, "#fff6e8", 700, 6], ["Free entry · Click to collect", 28, "#ffe2c4", 500]]), []);
  return (
    <group position={[-15, 0, 12]} rotation-y={0.35}
      onClick={(event) => { event.stopPropagation(); onOpen(); }}
      onPointerOver={() => { document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { document.body.style.cursor = ""; }}>
      <mesh position-y={1.4} castShadow><boxGeometry args={[4, 2.8, 3]} /><meshStandardMaterial color="#f4ece0" /></mesh>
      <mesh position={[0, 1.6, 1.51]}><planeGeometry args={[2.6, 1.2]} /><meshStandardMaterial color="#20313a" metalness={0.4} roughness={0.2} /></mesh>
      <mesh position={[0, 3.25, 0.2]} rotation-x={0.2} castShadow><boxGeometry args={[4.8, 0.2, 3.8]} /><meshStandardMaterial color="#c4492f" /></mesh>
      <mesh position={[0, 3.9, 1.6]}><planeGeometry args={[4, 1.5]} /><meshBasicMaterial map={sign} toneMapped={false} /></mesh>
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
      <Outdoors><Fountain /></Outdoors>
      <TicketBooth onOpen={onTicket} />
    </group>
  );
}
