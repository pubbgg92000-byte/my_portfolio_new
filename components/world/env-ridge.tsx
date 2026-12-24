"use client";

// Distant hills behind the sea: one merged mesh, one draw call, tinted toward the sky by the fog.
import { useMemo } from "react";
import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { useDispose } from "./use-dispose";

const SEGMENTS = 220, ROWS = 7;
const wave = (a: number, k: number, p: number) => Math.sin(a * k + p);
/** Ridge height in metres; it dips to nothing in the south so the pier looks over open water. */
function crest(angle: number, layer: number) {
  const north = Math.max(0, Math.cos(angle)) ** .7;
  const shape = .55 + .22 * wave(angle, 5, layer * 2.1) + .15 * wave(angle, 11, layer) + .08 * wave(angle, 23, layer * 4) + .05 * Math.abs(wave(angle, 41, layer));
  return north * shape * (layer ? 120 : 70);
}

export function Ridge() {
  const geometry = useMemo(() => {
    const position: number[] = [], color: number[] = [], index: number[] = [];
    const low = new Color("#52704a"), high = new Color("#8d9384"), c = new Color();
    for (const layer of [0, 1]) {
      const base = position.length / 3, radius = 640 + layer * 190;
      for (let i = 0; i <= SEGMENTS; i++) {
        const angle = (i / SEGMENTS - .5) * Math.PI;
        const top = crest(angle, layer);
        for (let j = 0; j <= ROWS; j++) {
          const v = j / ROWS;
          // Spurs and gullies: the slope moves in and out along the ridge.
          const r = radius - (1 - v) * (110 + 35 * wave(angle, 31, layer + v * 2)) + 12 * wave(angle, 67, v * 5);
          position.push(Math.sin(angle) * r, -6 + top * v ** 1.25, -Math.cos(angle) * r);
          c.copy(low).lerp(high, Math.max(0, v * top / 95 - .25)).multiplyScalar(.9 + .12 * wave(angle, 53, v * 9));
          color.push(c.r, c.g, c.b);
          if (i < SEGMENTS && j < ROWS) {
            const a = base + i * (ROWS + 1) + j, b = a + ROWS + 1;
            index.push(a, b, a + 1, b, b + 1, a + 1);
          }
        }
      }
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(position, 3));
    g.setAttribute("color", new Float32BufferAttribute(color, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  }, []);
  useDispose(() => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} frustumCulled={false} matrixAutoUpdate={false}><meshStandardMaterial vertexColors roughness={1} side={2} /></mesh>;
}
