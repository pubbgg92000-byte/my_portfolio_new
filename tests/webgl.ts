import { type Page, test } from "@playwright/test";

/** Skips a test of the running world where the browser only draws in software, as on CI: there the page may offer the directory instead. */
export async function needsGraphicsCard(page: Page) {
  const supported = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    const info = gl?.getExtension("WEBGL_debug_renderer_info"), renderer = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl && !/swiftshader|llvmpipe|software/i.test(renderer);
  });
  test.skip(!supported, "This browser has no WebGL on a graphics card");
}
