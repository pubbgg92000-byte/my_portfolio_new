/**
 * Whether a graphics card draws WebGL here. Without one the browser draws on the processor, at about one picture a second.
 * Uses nothing from outside, because the tests also run it inside the page.
 */
export function hasGraphics() {
  const gl = document.createElement("canvas").getContext("webgl2"); if (!gl) return false;
  const named = gl.getExtension("WEBGL_debug_renderer_info"), name = `${gl.getParameter(named ? named.UNMASKED_RENDERER_WEBGL : gl.RENDERER)}`;
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return !/swiftshader|llvmpipe|softpipe|basic render|software/i.test(name);
}
