// Bakes the walkable world into one navmesh file. Run it after any change to layout.ts, mansion-rooms.ts or the colliders:
//   npm run navmesh
import { writeFileSync } from "node:fs";
import { ANY_QUERY_FILTER, createFindNearestPolyResult, findNearestPoly, getNodeByRef } from "navcat";
import { generateTiledNavMesh } from "navcat/blocks";
import { navSource, navStamp } from "../components/world/nav-source.ts";

const cell = .15, high = .1, radius = .36, tall = 1.9, climb = .32, tile = 160;
const started = Date.now();
const { navMesh } = generateTiledNavMesh(navSource(), {
  cellSize: cell, cellHeight: high, tileSizeVoxels: tile, tileSizeWorld: tile * cell,
  walkableRadiusWorld: radius, walkableRadiusVoxels: Math.ceil(radius / cell),
  walkableClimbWorld: climb, walkableClimbVoxels: Math.ceil(climb / high),
  walkableHeightWorld: tall, walkableHeightVoxels: Math.ceil(tall / high),
  walkableSlopeAngleDegrees: 50, borderSize: Math.ceil(radius / cell) + 3,
  minRegionArea: 40, mergeRegionArea: 200, maxSimplificationError: 1.1, maxEdgeLength: 24, maxVerticesPerPoly: 6,
  detailSampleDistance: 3, detailSampleMaxError: .12,
});
// Only what can be reached on foot from the plaza is kept: no roofs, wall tops or closed yards.
const start = findNearestPoly(createFindNearestPolyResult(), navMesh, [0, .1, 40], [3, 1, 3], ANY_QUERY_FILTER);
const reached = new Set([start.nodeRef]), queue = [start.nodeRef];
while (queue.length) for (const l of getNodeByRef(navMesh, queue.pop()).links) {
  const { toNodeRef } = navMesh.links[l];
  if (!reached.has(toNodeRef)) { reached.add(toNodeRef); queue.push(toNodeRef); }
}
const keep = {};
for (const ref of reached) { const { tileId, polyIndex } = getNodeByRef(navMesh, ref); (keep[tileId] ??= []).push(polyIndex); }
const EXTERNAL = 0x8000, origin = navMesh.origin, size = navMesh.tileWidth, tiles = [];
for (const [id, list] of Object.entries(keep)) {
  const t = navMesh.tiles[id], index = new Map(list.sort((a, b) => a - b).map((p, i) => [p, i])), verts = new Map(), v = [], p = [];
  const x = origin[0] + t.tileX * size, z = origin[2] + t.tileY * size;
  const vertex = (i) => {
    if (!verts.has(i)) { verts.set(i, verts.size); v.push(Math.round((t.vertices[i * 3] - x) / cell), Math.round((t.vertices[i * 3 + 1] - origin[1]) / high), Math.round((t.vertices[i * 3 + 2] - z) / cell)); }
    return verts.get(i);
  };
  for (const i of list) {
    const { vertices, neis } = t.polys[i];
    p.push(vertices.length, ...vertices.map(vertex), ...neis.map((n) => n === 0 || n & EXTERNAL ? n : index.has(n - 1) ? index.get(n - 1) + 1 : 0));
  }
  tiles.push({ at: [t.tileX, t.tileY], y: [t.bounds[1], t.bounds[4]].map((n) => Math.round(n * 100) / 100), v, p });
}
const text = JSON.stringify({ stamp: navStamp(), cell, high, tile: size, origin, agent: [radius, tall, climb], tiles });
const out = new URL("../public/models/world/navmesh-v1.json", import.meta.url);
writeFileSync(out, text);
console.log(`${tiles.length} tiles, ${reached.size} polygons, ${(text.length / 1024).toFixed(0)} kB, ${((Date.now() - started) / 1000).toFixed(1)} s`);
