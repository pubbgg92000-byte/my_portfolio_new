"use client";
import { useTexture } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import { RepeatWrapping, SRGBColorSpace } from "three";

/** Local photographic PBR maps, independently tiled for each architectural surface. */
export function Surface({ asset = "marble_01", repeat = [1, 1], color = "#ffffff" }: { asset?: "marble_01" | "plastered_wall" | "wood_planks"; repeat?: [number, number]; color?: string }) {
  const source = useTexture(["color", "normal", "roughness"].map((map) => `/textures/museum/${asset}-${map}${asset === "plastered_wall" ? ".jpg" : "-v2.webp"}`));
  const [x, y] = repeat;
  const maps = useMemo(() => source.map((texture, i) => {
    const copy = texture.clone(); copy.wrapS = copy.wrapT = RepeatWrapping; copy.repeat.set(x, y); copy.anisotropy = 8; if (i === 0) copy.colorSpace = SRGBColorSpace; copy.needsUpdate = true; return copy;
  }), [source, x, y]);
  useEffect(() => () => maps.forEach(map => map.dispose()), [maps]);
  return <meshStandardMaterial color={color} map={maps[0]} normalMap={maps[1]} normalScale={[.4, .4]} roughnessMap={maps[2]} roughness={.85} metalness={0} />;
}
