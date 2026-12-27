"use client";
/**
 * Island-wide scenery that is one mesh (roads, ground, houses) is drawn whole as soon as a corner of it is in the picture.
 * <Squares> cuts such a mesh into squares of ground and puts them in one BatchedMesh: still one draw call, but only the
 * squares in view are drawn, and in the shadow pass only those the light can use. <Outdoors> also hides the squares that
 * stand behind the house or beside an open door, by the balls in `userData.squares`.
 */
import { type ComponentPropsWithoutRef, type Ref, useMemo } from "react";
import { BatchedMesh, BufferAttribute, BufferGeometry, type Material, type Sphere } from "three";
import { useDispose } from "./use-dispose";

/** The triangles of `source` sorted into squares of `side` metres on the ground, by their middle. Corners on a border are kept in both. */
export function cutSquares(source: BufferGeometry, side: number): BufferGeometry[] {
  const { position } = source.attributes, index = source.index, corners = index ? index.count : position.count;
  const squares = new Map<string, number[]>(), at = (i: number) => index ? index.getX(i) : i;
  for (let i = 0; i + 2 < corners; i += 3) {
    const a = at(i), b = at(i + 1), c = at(i + 2);
    const key = `${Math.floor((position.getX(a) + position.getX(b) + position.getX(c)) / 3 / side)},${Math.floor((position.getZ(a) + position.getZ(b) + position.getZ(c)) / 3 / side)}`;
    const list = squares.get(key);
    if (list) list.push(a, b, c); else squares.set(key, [a, b, c]);
  }
  return [...squares.values()].map((list) => {
    const place = new Map<number, number>(), order: number[] = [];
    const corner = list.map((v) => { let n = place.get(v); if (n === undefined) { place.set(v, n = order.length); order.push(v); } return n; });
    const square = new BufferGeometry();
    for (const [name, a] of Object.entries(source.attributes)) {
      const data = new (a.array.constructor as Float32ArrayConstructor)(order.length * a.itemSize);
      order.forEach((v, n) => { for (let k = 0; k < a.itemSize; k++) data[n * a.itemSize + k] = a.array[v * a.itemSize + k]; });
      square.setAttribute(name, new BufferAttribute(data, a.itemSize, a.normalized));
    }
    return square.setIndex(corner);
  });
}

/** `geometry` stays with the caller, who also frees it. It must not be moved by its shader, or squares at the edge of the picture go missing. */
export function Squares({ geometry, material, side = 40, ref, ...rest }: { geometry: BufferGeometry; material: Material; side?: number; ref?: Ref<BatchedMesh> } & Omit<ComponentPropsWithoutRef<"mesh">, "geometry" | "material">) {
  const mesh = useMemo(() => {
    const squares = cutSquares(geometry, side);
    const count = (of: (g: BufferGeometry) => number) => squares.reduce((n, g) => n + of(g), 0);
    const batch = new BatchedMesh(squares.length, count((g) => g.attributes.position.count), count((g) => g.index!.count), material);
    batch.userData.squares = squares.map((square): Sphere => {
      batch.addInstance(batch.addGeometry(square));
      square.computeBoundingSphere(); square.dispose();
      return square.boundingSphere!;
    });
    batch.sortObjects = false; batch.frustumCulled = false; batch.name = "squares";
    return batch;
  }, [geometry, material, side]);
  useDispose(() => mesh.dispose(), [mesh]);
  return <primitive object={mesh} ref={ref} {...rest} />;
}
