"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry, Euler, type InstancedMesh, LatheGeometry, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Quaternion, RingGeometry, SphereGeometry, Vector2, Vector3 } from "three";
import { merge, painted } from "./env-geom";
import { SEA_LEVEL } from "./layout";
import { playerState } from "./player-state";
import { isPhone } from "./quality";
import { createCrabs, leap, stepCrabs } from "./sea-life";
import { useDispose } from "./use-dispose";

const flat = (g: BufferGeometry) => (g.index ? g.toNonIndexed() : g);
const SHELL = "#c4512d", DARK = "#8f3620";
/** About 17 cm across, facing +z. */
function crab() {
  const parts = [painted(flat(new SphereGeometry(1, 10, 6).scale(.075, .032, .055).translate(0, .06, 0)), SHELL), painted(flat(new SphereGeometry(1, 8, 4).scale(.066, .018, .048).translate(0, .046, 0)), "#e6b48c"),
    painted(flat(new CylinderGeometry(1, 1, .002, 14).scale(.085, 1, .06).translate(0, .006, 0)), "#7d6744")]; // the shade under it
  for (const s of [-1, 1]) {
    parts.push(painted(flat(new CylinderGeometry(.008, .01, .06, 4).rotateZ(s * .9).rotateY(-s * .7).translate(s * .085, .06, .045)), DARK));
    parts.push(painted(flat(new SphereGeometry(1, 6, 4).scale(.026, .018, .034).translate(s * .1, .07, .078)), SHELL));
    parts.push(painted(flat(new CylinderGeometry(.004, .004, .03, 4).translate(s * .022, .1, .042)), DARK), painted(flat(new SphereGeometry(.008, 5, 4).translate(s * .022, .117, .042)), "#1a1412"));
    for (let i = 0; i < 3; i++) parts.push(painted(flat(new CylinderGeometry(.005, .004, .085, 4).rotateZ(s * .95).translate(s * .1, .034, -.035 + i * .03)), DARK));
  }
  return merge(parts);
}
/** About 45 cm long, swimming towards +z. */
function fish() {
  const side = ([[0, -.2], [.022, -.17], [.05, -.06], [.06, .04], [.045, .14], [.02, .2], [0, .215]] as const).map(([r, y]) => new Vector2(r, y));
  const parts = [painted(flat(new LatheGeometry(side, 10).rotateX(Math.PI / 2).scale(.62, 1.15, 1)), "#9fb8c4")];
  const fin = (g: BufferGeometry) => parts.push(painted(flat(g), "#4e6f80"));
  fin(new ConeGeometry(.085, .12, 4).scale(.12, 1, 1).rotateX(Math.PI / 2).translate(0, 0, -.235));
  fin(new ConeGeometry(.05, .08, 4).scale(.12, 1, 1).translate(0, .09, 0));
  for (const s of [-1, 1]) { fin(new BoxGeometry(.07, .004, .035).rotateZ(-s * .5).translate(s * .06, -.02, .06)); parts.push(painted(flat(new SphereGeometry(.009, 5, 4).translate(s * .024, .015, .16)), "#101418")); }
  return merge(parts);
}

const m = new Matrix4(), q = new Quaternion(), e = new Euler(0, 0, 0, "YXZ"), p = new Vector3(), one = new Vector3(1, 1, 1), size = new Vector3();
const GONE = new Matrix4().makeScale(0, 0, 0);

/** Three draw calls, and only near the beach. */
export function SeaLife() {
  const phone = useMemo(isPhone, []), CRABS = phone ? 6 : 14, FISH = phone ? 4 : 9;
  const kit = useMemo(() => ({
    crab: crab(), fish: fish(), ring: new RingGeometry(.8, 1, 28).rotateX(-Math.PI / 2),
    skin: new MeshStandardMaterial({ vertexColors: true, roughness: .45 }), foam: new MeshBasicMaterial({ color: "#f3fbff", transparent: true, opacity: .55, depthWrite: false }),
  }), []);
  useDispose(() => Object.values(kit).forEach((x) => x.dispose()), [kit]);
  const crabs = useMemo(() => createCrabs(CRABS), [CRABS]);
  const a = useRef<InstancedMesh>(null), b = useRef<InstancedMesh>(null), c = useRef<InstancedMesh>(null);
  useFrame(({ camera, clock }, delta) => {
    if (!a.current || !b.current || !c.current) return;
    const seen = Math.hypot(camera.position.x, camera.position.z - 258) < 85;
    a.current.visible = b.current.visible = c.current.visible = seen;
    if (!seen) return;
    const t = clock.elapsedTime;
    stepCrabs(crabs, Math.min(delta, .1), t, playerState);
    crabs.forEach((k, i) => {
      const run = Math.min(1, k.speed * 3);
      e.set(0, k.heading, Math.sin(t * 26 + i) * .07 * run);
      a.current!.setMatrixAt(i, m.compose(p.set(k.x, k.y + Math.abs(Math.sin(t * 26 + i)) * .008 * run, k.z), q.setFromEuler(e), one));
    });
    for (let i = 0; i < FISH; i++) {
      const f = leap(i, t);
      if (f.out) { e.set(-f.pitch, f.heading, 0); b.current.setMatrixAt(i, m.compose(p.set(f.x, f.y, f.z), q.setFromEuler(e), one)); } else b.current.setMatrixAt(i, GONE);
      if (f.ring >= 0) { const s = (.12 + f.ring * .8) * Math.min(1, (1 - f.ring) * 3); c.current.setMatrixAt(i, m.compose(p.set(f.ringX, SEA_LEVEL + .05, f.ringZ), q.identity(), size.set(s, 1, s))); } else c.current.setMatrixAt(i, GONE);
    }
    for (const x of [a, b, c]) x.current!.instanceMatrix.needsUpdate = true;
  });
  return <>
    <instancedMesh ref={a} args={[kit.crab, kit.skin, CRABS]} frustumCulled={false} />
    <instancedMesh ref={b} args={[kit.fish, kit.skin, FISH]} frustumCulled={false} />
    <instancedMesh ref={c} args={[kit.ring, kit.foam, FISH]} frustumCulled={false} renderOrder={2} />
  </>;
}
