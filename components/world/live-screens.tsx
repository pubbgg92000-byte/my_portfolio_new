"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, LinearFilter, type Mesh, type MeshBasicMaterial, SRGBColorSpace, type Texture, VideoTexture } from "three";
import { drawLive, type LiveDemo } from "./live-draw";
import { roomAt } from "./mansion-derive";
import { playerState } from "./player-state";
import { isPhone } from "./quality";
import { useDispose } from "./use-dispose";

type Spot = { position: [number, number, number]; rotY: number; /** Left out outdoors. */ room?: string };
/** Screens only run this close, and only in the visitor's room. */
const NEAR = 15;
const reach = ({ position: [x, y, z], room }: Spot, near = NEAR) => {
  const d = Math.hypot(playerState.x - x, playerState.z - z);
  return d < near && Math.abs(playerState.y - y) < 5 && (!room || roomAt(playerState.x, playerState.z, playerState.y)?.id === room) ? d : Infinity;
};

/** A picture redrawn a few times a second while someone is there to see it. */
export function LiveScreen({ demo, spot, width, onOpen }: { demo: LiveDemo; spot: Spot; width: number; onOpen: () => void }) {
  const { canvas, map } = useMemo(() => {
    const canvas = document.createElement("canvas"), phone = isPhone();
    canvas.width = phone ? 640 : 1024; canvas.height = phone ? 360 : 576;
    drawLive(demo, canvas.getContext("2d")!, canvas.width, canvas.height, 3);
    const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.generateMipmaps = false; map.minFilter = LinearFilter;
    return { canvas, map };
  }, [demo]);
  useDispose(() => map.dispose(), [map]);
  const wait = useRef(0);
  useFrame(({ clock }, delta) => {
    if ((wait.current -= delta) > 0) return;
    const near = reach(spot) < Infinity;
    // From the next room only the time has to stay right.
    wait.current = near ? (isPhone() ? 1 / 8 : 1 / 14) : 1;
    drawLive(demo, canvas.getContext("2d")!, canvas.width, canvas.height, clock.elapsedTime);
    map.needsUpdate = true;
  });
  return <mesh position={spot.position} rotation-y={spot.rotY} onClick={(e) => { e.stopPropagation(); onOpen(); }}
    onPointerOver={() => { document.body.style.cursor = "pointer"; }} onPointerOut={() => { document.body.style.cursor = ""; }}>
    <planeGeometry args={[width, width * 0.5625]} /><meshBasicMaterial map={map} toneMapped={false} />
  </mesh>;
}

/** Distance of every recording that wants to play. Only the nearest one does, so one video is decoded at a time. */
const claims = new Map<object, number>();
const savesData = () => !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;

/** Silent recordings of the live sites, one after another. Shows `children` (the still picture) until a frame has arrived. */
export function VideoScreen({ sources, spot, width, near, onOpen }: { sources: string[]; spot: Spot; width: number; near?: number; onOpen?: () => void }) {
  const mesh = useRef<Mesh>(null);
  const state = useRef<{ video: HTMLVideoElement; map: Texture; at: number } | null>(null);
  const wait = useRef(0);
  const list = sources.join("|");
  useEffect(() => {
    const key = state;
    return () => {
      claims.delete(key);
      const s = key.current;
      if (s) { s.video.pause(); s.video.removeAttribute("src"); s.video.load(); s.map.dispose(); key.current = null; }
    };
  }, [list]);
  useFrame((_, delta) => {
    if ((wait.current -= delta) > 0) return;
    wait.current = .25;
    const d = savesData() ? Infinity : reach(spot, near);
    if (d < Infinity) claims.set(state, d); else claims.delete(state);
    const mine = d < Infinity && [...claims.values()].every((o) => o >= d);
    if (mine && !state.current) {
      const video = document.createElement("video");
      video.muted = true; video.playsInline = true; video.loop = sources.length === 1; video.preload = "auto"; video.src = sources[0];
      const map = new VideoTexture(video); map.colorSpace = SRGBColorSpace;
      const s = state.current = { video, map, at: 0 };
      video.addEventListener("ended", () => { s.at = (s.at + 1) % sources.length; video.src = sources[s.at]; void video.play().catch(() => {}); });
      video.addEventListener("playing", () => {
        if (!mesh.current) return;
        const mat = mesh.current.material as MeshBasicMaterial;
        if (mat.map !== map) { mat.map = map; mat.needsUpdate = true; }
        mesh.current.visible = true;
      });
    }
    const video = state.current?.video;
    if (!video) return;
    if (mine && video.paused && !video.ended) void video.play().catch(() => {});
    else if (!mine && !video.paused) video.pause();
  });
  // The world stops drawing when a panel opens or the tab is hidden: nothing on the wall should keep decoding.
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = state.current;
      if (s && !s.video.paused && (document.hidden || performance.now() - lastFrame.at > 600)) s.video.pause();
    }, 500);
    return () => window.clearInterval(id);
  }, []);
  useFrame(() => { lastFrame.at = performance.now(); });
  const [x, y, z] = spot.position, out = .012;
  return <mesh ref={mesh} visible={false} position={[x + Math.sin(spot.rotY) * out, y, z + Math.cos(spot.rotY) * out]} rotation-y={spot.rotY} onClick={onOpen ? (e) => { e.stopPropagation(); onOpen(); } : undefined}>
    <planeGeometry args={[width, width * 0.5625]} /><meshBasicMaterial toneMapped={false} />
  </mesh>;
}
const lastFrame = { at: 0 };
