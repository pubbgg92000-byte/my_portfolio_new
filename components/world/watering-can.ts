/** A watering can in somebody's right hand, and the water that falls from its rose. Drawn in the frame of the body that holds it. */
import { BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, DynamicDrawUsage, Group, LineBasicMaterial, LineSegments, Mesh, MeshStandardMaterial, type Object3D, TorusGeometry, Vector3 } from "three";
import { merge, painted } from "./env-geom";
import { mulberry32 } from "./people-crowd";

const DROPS = 84, G = 9.8;
/** The middle of the rose, in the frame of the can, whose handle is at the origin. */
const ROSE = new Vector3(0, -.075, .4);
/** Seconds a drop falls from height `h` when it leaves with `up` m/s. */
export const fall = (h: number, up: number) => (up + Math.sqrt(up * up + 2 * G * Math.max(h, 0))) / G;

function shape() {
  const parts: BufferGeometry[] = [], add = (g: BufferGeometry, colour: string) => parts.push(painted(g.index ? g.toNonIndexed() : g, colour));
  add(new CylinderGeometry(.092, .1, .2, 14).translate(0, -.2, 0), "#4f7a5c");
  add(new CylinderGeometry(.094, .094, .012, 14).translate(0, -.1, 0), "#c9a45c");
  add(new CylinderGeometry(.102, .102, .014, 14).translate(0, -.295, 0), "#c9a45c");
  add(new TorusGeometry(.095, .009, 6, 12, Math.PI).rotateY(Math.PI / 2).translate(0, -.095, 0), "#c9a45c");
  // The spout goes from low on the front up to the rose.
  add(new CylinderGeometry(.013, .022, .36, 8).rotateX(1.02).translate(0, -.175, .24), "#4f7a5c");
  add(new ConeGeometry(.036, .05, 12).rotateX(1.02 + Math.PI).translate(0, -.08, .392), "#c9a45c");
  return merge(parts);
}

export function createCan(root: Object3D) {
  const can = new Group(), rand = mulberry32(17), geometry = shape(), metal = new MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .35 });
  can.add(new Mesh(geometry, metal));
  const lines = new BufferGeometry(), position = new BufferAttribute(new Float32Array(DROPS * 6), 3).setUsage(DynamicDrawUsage);
  lines.setAttribute("position", position);
  const wet = new LineBasicMaterial({ color: "#e4f3fb", transparent: true, opacity: .72, depthWrite: false });
  const water = new LineSegments(lines, wet);
  water.frustumCulled = false; water.visible = false;
  root.add(can, water);
  const drops = Array.from({ length: DROPS }, () => { const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * .03; return { x: Math.cos(a) * r, y: Math.sin(a) * r, late: rand(), speed: .9 + rand() * .25 }; });
  const from = new Vector3();
  let flow = 0;
  return {
    can, water,
    /** `hand` in the frame of the body; `pour` 0 (level) to 1. */
    update(dt: number, time: number, hand: Vector3, sweep: number, pour: number, far: boolean) {
      can.position.copy(hand); can.rotation.set(.08 + pour * .6, sweep, 0, "YXZ"); can.updateMatrix();
      // Water comes a moment after the can tips, and stops at once when it comes back.
      flow += (Number(pour > .75) - flow) * (1 - Math.exp(-dt * (pour > .75 ? 5 : 16)));
      water.visible = flow > .04 && !far;
      if (!water.visible) return;
      from.copy(ROSE).applyMatrix4(can.matrix);
      const a = position.array as Float32Array, sx = Math.sin(sweep), sz = Math.cos(sweep);
      drops.forEach((d, i) => {
        const y0 = from.y + d.y, up = .25, life = fall(y0, up), t = ((time / life + d.late) % 1) * life, k = i / DROPS < flow ? 1 : 0;
        for (const [end, s] of [[0, t], [1, Math.max(0, t - .022)]] as const) {
          const out = d.speed * (1 + d.y * 7) * s, o = i * 6 + end * 3;
          a[o] = from.x + d.x * sz * (1 + s * 3) + sx * out; a[o + 1] = k ? Math.max(.01, y0 + up * s - G * s * s / 2) : -9; a[o + 2] = from.z - d.x * sx * (1 + s * 3) + sz * out;
        }
      });
      position.needsUpdate = true;
    },
    dispose() { geometry.dispose(); metal.dispose(); lines.dispose(); wet.dispose(); can.removeFromParent(); water.removeFromParent(); },
  };
}
