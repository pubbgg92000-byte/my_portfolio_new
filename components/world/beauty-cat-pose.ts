import { Color, type Group, Mesh, type MeshStandardMaterial, Vector3, Vector4 } from "three";
import type { CatLife } from "./beauty-cat-life";

// Apply the same rest pose after bone skinning or morph animation. Work in
// metres along the cat's right/up/forward axes so paws stay on the ground.
const POSE = /* glsl */ `
  vec3 rel = (modelMatrix * vec4(transformed, 1.)).xyz - catOrigin;
  vec3 forward = vec3(catAxis.x, 0., catAxis.y);
  vec3 side = vec3(forward.z, 0., -forward.x);
  vec3 p = vec3(dot(rel,side), rel.y, dot(rel,forward)) / catAxis.z;
  float sit = catPose.x, sleepWeight = catPose.y;
  float rear = 1. - smoothstep(-.12, .09, p.z);
  float head = smoothstep(.035,.13,p.z) * smoothstep(.095,.17,p.y);
  float tail = (1. - smoothstep(-.18,-.12,p.z)) * smoothstep(.115,.17,p.y);
  vec3 shift = vec3(0.);
  // The tail trails behind a turn and swings past before it settles.
  shift.x += tail * catSwing * min(max(0., -.12 - p.z) + max(0., p.y - .13), .2);
  // Seat the hips, fold the hocks forward and raise the chin.
  shift.y -= min(p.y * .77, .103) * rear * sit;
  shift.z += rear * (1. - smoothstep(.02,.15,p.y)) * .06 * sit;
  shift.y += head * (.024 * sit + catPose.z);
  // Tuck the paws and lower the chest. The face rests against the shoulder.
  shift.y -= min(.83 * p.y, .11 + head * .018) * sleepWeight;
  shift.x += head * .038 * sleepWeight;
  shift.z -= head * .033 * sleepWeight;
  shift.y += smoothstep(.05,.16,p.y) * catPose.w;
  // Collapse the separate eye shells to a dark curved lid when napping.
  #ifdef CAT_CLASSIC
    bool eye = color.r < .002 || color.g > .95 || (color.g > .24 && color.b < .09);
    if (eye && p.z > .12 && p.y > .15) {
      float lid = .217 + .004 * cos((p.x + .03) * 80.);
      shift.y += (lid - p.y) * sleepWeight * .96;
      vColor.rgb = mix(vColor.rgb, vec3(.015), sleepWeight);
    }
  #endif
  #ifdef CAT_DETAILS
    if (position.y > .232 && position.y < .30 && abs(position.z) < .09) {
      shift.y += (.26 - position.y) * sleepWeight * .94;
      vColor.rgb = mix(vColor.rgb, vec3(.015), sleepWeight);
    }
  #endif
  float rest = sit + sleepWeight;
  shift.x += tail * (.085 * rest + catPose.w * 5.);
  shift.y -= tail * max(0.,p.y-.175) * rest * .96;
  shift.z += tail * (.07 * sit + .18 * sleepWeight);
  vec3 delta = (shift.x * side + vec3(0.,shift.y,0.) + shift.z * forward) * catAxis.z;
  // Inverse of the orthogonal, possibly scaled mesh axes (including the hat).
  mat3 basis = mat3(modelMatrix);
  transformed += (delta * basis) / max(vec3(.000001), vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2])));
`;

export function catPose(scene: Group, hat: Mesh, kitten: boolean, coat?: string) {
  /** A spring at the root of the tail: how far it is bent to the side, how fast it moves, and the way the cat faced last. */
  const swing = { value: 0 }, tail = { speed: 0, heading: Number.NaN };
  const pose = new Vector4(0, 0, 0, 0), origin = new Vector3(), axis = new Vector3();
  const owned: MeshStandardMaterial[] = [];
  function prepare(source: MeshStandardMaterial, body: boolean) {
    const m = source.clone();
    owned.push(m);
    const classic = body && source.name === "coat";
    const tint = classic && !!coat;
    if (classic) m.defines = { ...m.defines, CAT_CLASSIC: 1 };
    else if (body && m.vertexColors) m.defines = { ...m.defines, CAT_DETAILS: 1 };
    m.customProgramCacheKey = () => tint ? "cat-coat" : "cat";
    m.onBeforeCompile = (s) => {
      s.uniforms.catPose = { value: pose };
      s.uniforms.catSwing = swing;
      s.uniforms.catOrigin = { value: origin };
      s.uniforms.catAxis = { value: axis };
      s.vertexShader = "uniform vec4 catPose; uniform vec3 catOrigin, catAxis; uniform float catSwing;\n" +
        s.vertexShader.replace("#include <project_vertex>", POSE + "\n#include <project_vertex>");
      if (tint) {
        // Only replace the dark blue base fur. Leave pupils, stripes, socks and eyes alone.
        s.uniforms.catCoat = { value: new Color(coat) };
        s.vertexShader = "uniform vec3 catCoat;\n" + s.vertexShader.replace("#include <color_vertex>", `#include <color_vertex>
          if (color.b > color.r && color.r > .004 && color.b < .11) vColor.rgb = catCoat;`);
      }
    };
    return m;
  }
  scene.traverse(o => {
    if (o instanceof Mesh) o.material = Array.isArray(o.material)
      ? o.material.map(m => prepare(m, true)) : prepare(o.material, true);
  });
  const original = hat.material as MeshStandardMaterial;
  hat.material = prepare(original, false);
  return {
    update(life: CatLife, position: Vector3, time: number, dt: number, scale: number) {
      const { body, mood } = life;
      const t = time + life.offset, still = body.stride < .08;
      const blend = 1 - Math.exp(-dt * (still ? 4 : 12));
      origin.copy(position);
      const turned = Number.isNaN(tail.heading) ? 0 : Math.atan2(Math.sin(body.heading - tail.heading), Math.cos(body.heading - tail.heading));
      tail.heading = body.heading;
      const rest = Math.max(-1.6, Math.min(1.6, -turned / Math.max(dt, .001) * .7));
      // Damped to about a third of critical, in short steps: it overshoots once or twice.
      for (let left = Math.min(dt, .1); left > 0; left -= .016) {
        const h = Math.min(left, .016);
        tail.speed += ((rest - swing.value) * 70 - tail.speed * 6) * h; swing.value += tail.speed * h;
      }
      axis.set(Math.sin(body.heading), Math.cos(body.heading), scale * (kitten ? .66 : 1));
      pose.x += (Number(still && mood === "sit") - pose.x) * blend;
      pose.y += (Number(still && mood === "sleep") - pose.y) * blend;
      pose.z += ((mood === "greet" ? .02 + .009 * Math.sin(t * 8) : 0) - pose.z) * blend;
      pose.w = .003 * Math.sin(t * (mood === "sleep" ? 2.1 : 3.7));
    },
    dispose() { hat.material = original; owned.forEach(m => m.dispose()); },
  };
}
