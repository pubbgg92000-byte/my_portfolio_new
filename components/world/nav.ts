/**
 * Finding the way: routes over the baked navmesh (navcat). It covers everything that can be reached on foot from the plaza: both floors
 * and the roof terrace, the streets, the old town, the park and the beach. scripts/build-navmesh.mjs bakes it from nav-source.ts.
 */
import {
  addTile, buildTile, createFindNearestPolyResult, createNavMesh, DEFAULT_QUERY_FILTER, findNearestPoly, findPath, findRandomPointAroundCircle, raycast,
  type NavMesh, type NavMeshPoly, type NavMeshPolyDetail, type QueryFilter,
} from "navcat";
import { onRoad } from "./people-crowd";

export type Pt3 = [number, number, number];
/** Integers only: vertices in cells from the tile's corner, each polygon as [corner count, corners…, neighbours…]. */
export type PackedNav = { stamp: string; cell: number; high: number; tile: number; origin: Pt3; agent: Pt3; tiles: { at: [number, number]; y: [number, number]; v: number[]; p: number[] }[] };
export const NAV_URL = "/models/world/navmesh-v1.json";

export function unpackNav(data: PackedNav): NavMesh {
  const mesh = createNavMesh(), { cell, high, tile, origin, agent } = data;
  mesh.origin = [...origin]; mesh.tileWidth = mesh.tileHeight = tile;
  for (const { at: [tx, ty], y, v, p } of data.tiles) {
    const x = origin[0] + tx * tile, z = origin[2] + ty * tile;
    const vertices = v.map((n, i) => i % 3 === 0 ? x + n * cell : i % 3 === 1 ? origin[1] + n * high : z + n * cell);
    const polys: NavMeshPoly[] = [], detailMeshes: NavMeshPolyDetail[] = [], detailTriangles: number[] = [];
    for (let i = 0; i < p.length;) {
      const n = p[i++], corners = p.slice(i, i + n), neis = p.slice(i + n, i + n * 2);
      i += n * 2;
      polys.push({ vertices: corners, neis, flags: 1, area: 0 });
      detailMeshes.push({ verticesBase: 0, verticesCount: 0, trianglesBase: detailTriangles.length / 4, trianglesCount: n - 2 });
      // The polygon itself as a fan. The last number marks which sides are the polygon's own edges.
      for (let k = 2; k < n; k++) detailTriangles.push(0, k - 1, k, 4 | (k === 2 ? 1 : 0) | (k === n - 1 ? 16 : 0));
    }
    addTile(mesh, buildTile({
      tileX: tx, tileY: ty, tileLayer: 0, bounds: [x, y[0], z, x + tile, y[1], z + tile], vertices, polys, detailMeshes, detailVertices: [], detailTriangles,
      cellSize: cell, cellHeight: high, walkableRadius: agent[0], walkableHeight: agent[1], walkableClimb: agent[2],
    }));
  }
  return mesh;
}

/** People take the pavement: a metre of carriageway counts as five. */
const ON_FOOT: QueryFilter = {
  ...DEFAULT_QUERY_FILTER,
  passFilter: () => true,
  getCost: (a, b) => {
    const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), n = Math.min(12, Math.ceil(d / 4));
    let road = 0;
    for (let i = 0; i < n; i++) { const t = (i + .5) / n; if (a[1] < .6 && onRoad(a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t)) road++; }
    return d * (1 + 4 * (n ? road / n : 0));
  },
};
const REACH: Pt3 = [1.2, 1.1, 1.2];

export class Nav {
  constructor(readonly mesh: NavMesh) {}
  /** The closest place on foot, or null when there is none within `reach` metres sideways. */
  nearest(p: Pt3, reach = 1.2): Pt3 | null {
    const hit = findNearestPoly(createFindNearestPolyResult(), this.mesh, p, [reach, REACH[1], reach], ON_FOOT);
    return hit.success ? [...hit.position] as Pt3 : null;
  }
  /** The corners to walk by, start left out and the end last. Null when there is no way through. */
  route(from: Pt3, to: Pt3): Pt3[] | null {
    const found = findPath(this.mesh, from, to, REACH, ON_FOOT);
    if (!found.success || found.path.length < 1) return null;
    const last = found.path[found.path.length - 1].position;
    if (Math.hypot(last[0] - to[0], last[2] - to[2]) > REACH[0] * 1.5 || Math.abs(last[1] - to[1]) > REACH[1] + .2) return null;
    const path = found.path.map((p) => [...p.position] as Pt3);
    return path.length > 1 ? path.slice(1) : path;
  }
  /** Whether one can walk straight from one point to the other: nothing solid, and no drop, in between. */
  clear(from: Pt3, to: Pt3) {
    const start = findNearestPoly(createFindNearestPolyResult(), this.mesh, from, REACH, ON_FOOT);
    return start.success && raycast(this.mesh, start.nodeRef, start.position, to, ON_FOOT).t >= 1;
  }
  /** Somewhere within a walk of `radius` metres. */
  random(around: Pt3, radius: number, rand: () => number): Pt3 | null {
    const start = findNearestPoly(createFindNearestPolyResult(), this.mesh, around, REACH, ON_FOOT);
    if (!start.success) return null;
    const hit = findRandomPointAroundCircle(this.mesh, start.nodeRef, start.position, radius, ON_FOOT, rand);
    return hit.success ? [...hit.position] as Pt3 : null;
  }
}
export const lengthOf = (from: Pt3, path: Pt3[]) => path.reduce((n, p, i) => { const q = i ? path[i - 1] : from; return n + Math.hypot(p[0] - q[0], p[2] - q[2]); }, 0);

let nav: Nav | null = null, loading: Promise<Nav | null> | null = null;
/** The navmesh once it is here. Until then people keep to their own street. */
export const navNow = () => nav;
export function loadNav() {
  loading ??= fetch(NAV_URL).then((r) => r.ok ? r.json() : Promise.reject(new Error(String(r.status)))).then((d: PackedNav) => nav = new Nav(unpackNav(d))).catch(() => { loading = null; return null; });
  return loading;
}
