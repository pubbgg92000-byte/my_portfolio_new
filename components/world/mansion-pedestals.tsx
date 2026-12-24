"use client";
import { useGLTF } from "@react-three/drei";
import { type ThreeEvent, useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef } from "react";
import { Box3, Group, type Object3D, Vector3 } from "three";
import { PEDESTALS } from "./mansion-derive";
import { museumObject, objectUrl, PEDESTAL_TOP, type ObjectKey } from "./mansion-objects";
import { openWorldPanel } from "./places";

/** A copy of the object, centred on its own axis, standing on y = 0 (or centred on it) and scaled so its longest side is `size` metres. */
export function MuseumModel({ object, size, centred = false }: { object: ObjectKey; size?: number; centred?: boolean }) {
  const { scene } = useGLTF(objectUrl(object));
  const { copy, scale, offset } = useMemo(() => {
    // The lean is part of the measured shape, so a tilted object still stands on the pedestal.
    const copy = new Group(), body: Object3D = scene.clone(true);
    copy.add(body); copy.rotation.x = (museumObject(object).tilt ?? 0) * Math.PI / 180;
    const box = new Box3().setFromObject(copy), dims = box.getSize(new Vector3()), centre = box.getCenter(new Vector3());
    return { copy, scale: (size ?? museumObject(object).size) / Math.max(dims.x, dims.y, dims.z), offset: [-centre.x, centred ? -centre.y : -box.min.y, -centre.z] as const };
  }, [scene, object, size, centred]);
  return <group scale={scale}><group position={offset}><primitive object={copy} /></group></group>;
}

function Showpiece({ spot }: { spot: (typeof PEDESTALS)[number] }) {
  const root = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!root.current) return;
    const t = clock.elapsedTime + spot.x;
    root.current.rotation.y = t * .25;
    root.current.position.y = PEDESTAL_TOP + .07 + Math.sin(t * 1.1) * .025;
  });
  // Clicks reach objects through walls, so far-away ones are ignored.
  const near = (event: ThreeEvent<MouseEvent | PointerEvent>) => event.distance < 14;
  return (
    <group position={[spot.x, spot.y, spot.z]}>
      <group ref={root} position-y={PEDESTAL_TOP + .07}><MuseumModel object={spot.object} /></group>
      <mesh visible={false} position-y={.95}
        onClick={(event) => { if (near(event)) { event.stopPropagation(); openWorldPanel({ kind: "object", object: spot.object }); } }}
        onPointerOver={(event) => { if (near(event)) { event.stopPropagation(); document.body.style.cursor = "pointer"; } }}
        onPointerOut={() => { document.body.style.cursor = ""; }}>
        <boxGeometry args={[1, 1.9, 1]} />
      </mesh>
    </group>
  );
}

/** The objects on show in the mounted rooms. Their pedestals are part of the room geometry. */
export function Pedestals({ ids }: { ids: string[] }) {
  return <>{PEDESTALS.filter((p) => ids.includes(p.room)).map((p) => <Suspense key={p.object} fallback={null}><Showpiece spot={p} /></Suspense>)}</>;
}
