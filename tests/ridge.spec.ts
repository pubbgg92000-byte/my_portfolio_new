import { expect, test } from "@playwright/test";
import { crest, RIDGE_FN, RIDGES } from "../components/world/ridge-shape";

const angles = Array.from({ length: 721 }, (_, i) => (i / 720 - .5) * Math.PI * 2);

test("the hills stand in the north and leave the sea open in the south", () => {
  for (const layer of [0, 1] as const) {
    for (const a of angles) {
      const h = crest(a, layer);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThanOrEqual(RIDGES[layer].height * 1.05);
      if (Math.abs(a) >= Math.PI / 2) expect(h).toBeLessThan(.01);
    }
    expect(Math.max(...angles.map((a) => crest(a, layer)))).toBeGreaterThan(RIDGES[layer].height * .6);
  }
});

test("the outline in the water is the outline of the hills", () => {
  // Runs the GLSL body as JavaScript, so the two can never drift apart unnoticed.
  const body = /float shape = ([^;]+);\s*return ([^;]+);/.exec(RIDGE_FN)!;
  const js = new Function("a", "layer", "height", "sin", "cos", "abs", "pow", "max", `const shape = ${body[1]}; return ${body[2]};`);
  for (const layer of [0, 1] as const) for (const a of angles) {
    expect(js(a, layer, RIDGES[layer].height, Math.sin, Math.cos, Math.abs, Math.pow, Math.max)).toBeCloseTo(crest(a, layer), 1);
  }
});

test("pages refuse plugins and framing", async ({ request }) => {
  const policy = (await request.get("/")).headers()["content-security-policy"];
  expect(policy).toContain("object-src 'none'");
  expect(policy).toContain("frame-ancestors 'none'");
});
