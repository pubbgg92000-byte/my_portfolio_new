"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { Group } from "three";
import { Mansion } from "./mansion";
import { Outdoors } from "./outdoors";
import { Fountain } from "./fountain";
import { PAVILION } from "./gate";
import { textTexture } from "./textures";
import { useDispose } from "./use-dispose";

function TicketBooth({ onOpen }: { onOpen: () => void }) {
  const sign = useMemo(() => textTexture(768, 96, "#194b48", [["TICKETS · FREE ENTRY", 50, "#f3e6c8", 700, 6]]), []);
  useDispose(() => sign.dispose(), [sign]);
  return (
    <group position={PAVILION.at} rotation-y={PAVILION.turn}
      onClick={(event) => { event.stopPropagation(); onOpen(); }}
      onPointerOver={() => { document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { document.body.style.cursor = ""; }}>
      {/* The stonework is part of the mansion's exterior; this unseen box takes the clicks. */}
      <mesh position-y={2}><boxGeometry args={[4.4, 4, 3.6]} /><meshBasicMaterial visible={false} /></mesh>
      <mesh position={[0, 3.27, 1.72]}><planeGeometry args={[3.7, .46]} /><meshBasicMaterial map={sign} toneMapped={false} /></mesh>
    </group>
  );
}

export function Museum({ onTicket }: { onTicket: () => void }) {
  const directions = useMemo(() => textTexture(512,160,"#194b48",[
    ["↑   PORTFOLIO MANSION",38,"#fff9eb",700,2],
    ["Main entrance · Galleries 01–08",24,"#ffe2a6",500],
  ]), []);
  // A signpost is only a few pixels tall from further away.
  const signs = useRef<Group>(null);
  useFrame(({ camera }) => { signs.current?.children.forEach((sign) => { sign.visible = Math.hypot(camera.position.x - sign.position.x, camera.position.z - sign.position.z) < 110; }); });
  return (
    <group>
      <group ref={signs}>{[230, 121].map(z => <group key={z} position={[11.5,0,z]} rotation-y={-.28}>
        <mesh position-y={1.35}><boxGeometry args={[.16,2.7,.16]} /><meshStandardMaterial color="#bb8945" /></mesh>
        <mesh position-y={2.7}><boxGeometry args={[4.8,1.5,.15]} /><meshBasicMaterial map={directions} /></mesh>
      </group>)}</group>
      <Mansion />
      <Outdoors><Fountain /></Outdoors>
      <TicketBooth onOpen={onTicket} />
    </group>
  );
}
