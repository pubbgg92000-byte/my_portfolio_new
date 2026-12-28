import { expect, test } from "@playwright/test";
import { ShaderLib } from "three";
import { stampBook, withBooks } from "../components/world/book-spines";
import { Builder } from "../components/world/mansion-build";

test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "Logic only"));

const part = (y: number) => (y > 3.5 ? "board" : y > 1.5 ? "top" : "spine");

test("the shader can read back which book a point is on, which face, and where on it", () => {
  for (const id of [0, 7, 399, 400, 98765]) for (const face of ["spine", "top", "board"] as const) for (const turned of [false, true]) for (let corner = 0; corner < 4; corner++) {
    const [x, y] = stampBook(id, face, corner, turned), book = Math.min(Math.floor((x - 1000) / 2), 399);
    expect(book).toBe(id % 400);
    expect([0, 1]).toContain(x - 1000 - book * 2);
    expect(part(y)).toBe(face);
  }
  // The title stands on the spine the same way up on every shelf.
  for (const turned of [false, true]) expect([0, 1, 2, 3].map((c) => stampBook(0, "spine", c, turned)[1])).toEqual([0, 0, 1, 1]);
});

test("only the faces added since the count get new coordinates", () => {
  const B = new Builder(), box = (x: number) => B.box("trim", x, 0, 0, 1, 1, 1, "#ffffff");
  box(0); const from = B.count("trim"); box(4);
  B.restamp("trim", from, (corner) => stampBook(3, "spine", corner, false));
  const uv = B.build().trim.getAttribute("uv");
  expect(from).toBe(24); expect(uv.count).toBe(48);
  for (let i = 0; i < uv.count; i++) expect(uv.getX(i) >= 1000, `vertex ${i}`).toBe(i >= from);
});

test("three.js still has the places where the books are drawn in", () => {
  const shader = { vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
  withBooks(shader);
  expect(shader.vertexShader).toContain("vBook = uv;");
  expect(shader.fragmentShader).toContain("vec3 bookColour(");
  expect(shader.fragmentShader).toContain("diffuseColor.rgb = bookColour(");
  expect(shader.fragmentShader).not.toMatch(/NaN|undefined/);
});
