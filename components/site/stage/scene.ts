import {
  NeutralToneMapping, BackSide, DirectionalLight, DoubleSide, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, OrthographicCamera,
  PCFShadowMap, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, ShapeGeometry, Shape, SphereGeometry, SRGBColorSpace, Texture, Vector2, Vector3, WebGLRenderer,
} from "three";
import { breathe, buildModel, colour, H, OPENING, PARTS, trace, W, type PartName } from "./model";
import { clamp, poseAt, screenAt, type View } from "./timeline";

export type Frame = {
  /** Where the visitor is: 0 is the hero, 1 to 5 the layers, 6 to 8 the finished screen. */
  at: number;
  /** The still picture, relative to the canvas, so that the object can stand exactly where it stands in the picture. */
  still: { x: number; y: number; w: number };
  pointer: { x: number; y: number };
  press: number;
  /** A screen asked for by pointing at or focusing its link; -1 follows the scroll. */
  held: number;
};

/** Softboxes in a warm grey room. They are what the metal reflects. */
function studio(renderer: WebGLRenderer) {
  const room = new Scene();
  room.add(new Mesh(new SphereGeometry(30, 24, 16), new MeshBasicMaterial({ color: colour("#e9e6df", .5), side: BackSide })));
  const box = (at: [number, number, number], w: number, h: number, power: number, tint: string) => {
    const light = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: colour(tint, power), side: DoubleSide }));
    light.position.set(...at).multiplyScalar(1.6);
    light.lookAt(0, 0, 0);
    room.add(light);
  };
  box([-4.5, 6.5, 5.5], 8, 8, 9, "#fffaf4");
  box([7.5, 2.2, 1.5], 2.6, 10, 9, "#f1f5ff");
  box([1, 4.5, -7], 10, 3, 7, "#ffffff");
  box([-3, .5, 9], 7, 14, 3, "#ffffff");
  box([6, 2, 9], 5, 14, 2.6, "#ffffff");
  box([0, -7, 0], 26, 26, .5, "#cfccc4");
  const maker = new PMREMGenerator(renderer);
  const map = maker.fromScene(room, .015);
  maker.dispose();
  room.traverse((item) => { if (item instanceof Mesh) { item.geometry.dispose(); item.material.dispose(); } });
  return map;
}

/** The parts are thin upright plates, so their soft shadow on the floor can be worked out instead of rendered. */
const floorShader = {
  vertex: "varying vec2 at; void main(){ vec4 w = modelMatrix * vec4(position,1.); at = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }",
  fragment: `
    varying vec2 at; uniform vec3 plates[6]; uniform float strength;
    float strip(float v, float half_, float soft){ return smoothstep(-half_-soft, -half_+soft, v) * (1. - smoothstep(half_-soft, half_+soft, v)); }
    void main(){
      float light = 1.;
      for (int i = 0; i < 6; i++) {
        float z = plates[i].x, thick = plates[i].y, near = plates[i].z;
        float away = max(0., z - at.y);
        float x = at.x - away * .42;
        float touch = strip(at.y - z, thick, .13) * strip(x, ${(W / 2 - .12).toFixed(2)}, .16);
        float drop = strip(at.y - z + .75, .75, .55) * strip(x, ${(W / 2 - .1).toFixed(2)}, .5);
        light *= 1. - near * (touch * .5 + drop * .2);
      }
      gl_FragColor = vec4(vec3(.075,.073,.066), (1. - light) * strength);
    }`,
};

/** One screen pushing the next one up, as a page scrolls. */
const screenShader = {
  vertex: "varying vec2 at; void main(){ at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
  fragment: `
    varying vec2 at; uniform sampler2D a, b; uniform float push, on; uniform vec2 size, fitA, fitB;
    vec3 show(sampler2D t, vec2 uv, vec2 fit){ return texture2D(t, vec2(uv.x * fit.x, 1. - (1. - uv.y) * fit.y)).rgb; }
    void main(){
      vec2 uv = at / size + .5;
      float edge = push * 1.02;
      vec3 c = uv.y > edge ? show(a, vec2(uv.x, uv.y - edge), fitA) : show(b, vec2(uv.x, uv.y - edge + 1.02), fitB);
      if (uv.y < edge && uv.y > edge - .02 && push < 1.) c = vec3(.04);
      gl_FragColor = vec4(c, on);
      #include <colorspace_fragment>
    }`,
};

export async function createScene(canvas: HTMLCanvasElement, screens: readonly string[]) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setClearColor(0, 0);

  await breathe();
  const scene = new Scene();
  const air = studio(renderer);
  scene.environment = air.texture;
  scene.environmentIntensity = .84;
  const sun = new DirectionalLight("#fffaf3", 1.9);
  sun.position.set(-4.5, 6.5, 6.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -3.4, right: 3.4, top: 3, bottom: -3, near: 1, far: 18 });
  sun.shadow.radius = 5;
  sun.shadow.bias = -.0004;
  sun.shadow.normalBias = .012;
  scene.add(sun);

  await breathe();
  const model = await buildModel();
  const object = new Group();
  for (const name of PARTS) object.add(model.parts[name]);
  scene.add(object);

  const plates = PARTS.map(() => new Vector3());
  const thickness: Record<PartName, number> = { chassis: .14, plate: .07, blocks: .08, glass: .035, key: .1, bezel: .06 };
  const floor = new Mesh(new PlaneGeometry(16, 16).rotateX(-Math.PI / 2), new ShaderMaterial({ vertexShader: floorShader.vertex, fragmentShader: floorShader.fragment, uniforms: { plates: { value: plates }, strength: { value: 1 } }, transparent: true, depthWrite: false }));
  floor.position.y = -H / 2 - .02;
  floor.renderOrder = -1;
  scene.add(floor);

  // Screens. They load after the object is on stage and show nothing until they have arrived.
  const pictures: (Texture | null)[] = screens.map(() => null);
  const uniforms = { a: { value: null as Texture | null }, b: { value: null as Texture | null }, push: { value: 0 }, on: { value: 0 }, size: { value: new Vector2(OPENING.w, OPENING.h) }, fitA: { value: new Vector2(1, 1) }, fitB: { value: new Vector2(1, 1) } };
  const glassScreen = new Mesh(new ShapeGeometry(trace(new Shape(), [0, 0, OPENING.w, OPENING.h, OPENING.r]), 10), new ShaderMaterial({ vertexShader: screenShader.vertex, fragmentShader: screenShader.fragment, uniforms, transparent: true }));
  glassScreen.position.z = .03;
  glassScreen.renderOrder = 4;
  glassScreen.visible = false;
  model.parts.bezel.add(glassScreen);
  const fit = (picture: Texture) => {
    const { width, height } = picture.image as ImageBitmap, want = OPENING.w / OPENING.h, has = width / height;
    return has > want ? new Vector2(want / has, 1) : new Vector2(1, has / want);
  };
  let gone = false;
  // Decoded away from the main thread, so a screen that arrives does not stop the scroll.
  const loadScreens = (then: () => void) => Promise.all(screens.map(async (src, i) => {
    try {
      const image = await createImageBitmap(await (await fetch(src)).blob(), { imageOrientation: "flipY" });
      if (gone) { image.close(); return true; }
      const picture = new Texture(image);
      Object.assign(picture, { flipY: false, colorSpace: SRGBColorSpace, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 8, needsUpdate: true });
      renderer.initTexture(picture);
      pictures[i] = picture;
      then();
      return true;
    } catch { return false; }
  })).then((arrived) => arrived.some(Boolean));

  const camera = new OrthographicCamera(-1, 1, 1, -1, .1, 60);
  let width = 1, height = 1, ratio = 1;
  const size = (w: number, h: number, dpr = ratio) => { width = w; height = h; ratio = dpr; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); };

  const look = new Vector3();
  function aim({ az, el, x, y, unit }: View) {
    const a = az * Math.PI / 180, e = el * Math.PI / 180;
    look.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    camera.position.copy(look).multiplyScalar(20);
    camera.lookAt(0, 0, 0);
    camera.left = -x / unit; camera.right = (width - x) / unit; camera.top = y / unit; camera.bottom = -(height - y) / unit;
    camera.updateProjectionMatrix();
  }

  function draw({ at, still, pointer, press, held }: Frame) {
    const pose = poseAt(at, { width, height, still });
    const calm = 1 - clamp((at - 5.4) / .5) * .75;
    aim({ ...pose.view, az: pose.view.az + pointer.x * 7 * calm, el: pose.view.el - pointer.y * 5 * calm });
    PARTS.forEach((name, i) => {
      const { y, z } = pose.parts[name], part = model.parts[name];
      part.position.set(0, y, z - (name === "key" ? press * .3 : 0));
      part.visible = y < 6.5;
      plates[i].set(z, thickness[name], (name === "glass" ? .25 : name === "key" || name === "blocks" ? .5 : 1) * (1 - clamp(y / 1.6)));
    });
    (floor.material as ShaderMaterial).uniforms.strength.value = clamp(pose.view.el / 9);
    const turn = screenAt(at, screens.length), { on } = turn;
    const { from, to, push } = held < 0 ? turn : { from: held, to: held, push: 0 };
    const a = pictures[from], b = pictures[to] ?? a;
    glassScreen.visible = on > 0 && !!a;
    if (glassScreen.visible) {
      uniforms.a.value = a; uniforms.b.value = b; uniforms.fitA.value = fit(a!); uniforms.fitB.value = fit(b!);
      uniforms.push.value = pictures[to] ? push : 0; uniforms.on.value = on;
    }
    renderer.render(scene, camera);
  }

  const dispose = () => {
    gone = true;
    model.dispose(); air.dispose(); sun.shadow.map?.dispose();
    floor.geometry.dispose(); (floor.material as ShaderMaterial).dispose();
    glassScreen.geometry.dispose(); (glassScreen.material as ShaderMaterial).dispose();
    pictures.forEach((picture) => { (picture?.image as ImageBitmap | undefined)?.close(); picture?.dispose(); });
    // Without this the browser keeps the graphics context until it tidies up, and visits add up.
    renderer.dispose();
    renderer.forceContextLoss();
  };
  /** Shaders are prepared before the first picture, so the page does not stop when the object appears. */
  const warm = async () => {
    // Hidden things are skipped otherwise, and would be prepared in the middle of the scroll.
    const hidden = PARTS.map((name) => model.parts[name]).filter((part) => !part.visible);
    for (const part of [...hidden, glassScreen]) part.visible = true;
    const ready = renderer.compileAsync(scene, camera);
    for (const part of [...hidden, glassScreen]) part.visible = false;
    await ready;
  };
  return { size, draw, warm, loadScreens, dispose, info: renderer.info };
}
export type StageScene = Awaited<ReturnType<typeof createScene>>;
