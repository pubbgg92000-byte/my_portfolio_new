import { existsSync, readFileSync, statSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { clockTheme, greeting } from "../components/world/live-draw";
import { experiments, projects } from "../content/projects/projects";

const works = [...projects, ...experiments];

test("every recording and its poster exist, and stay small", () => {
  const demos = works.flatMap((w) => w.demo ? [w.demo] : []);
  expect(demos.length).toBeGreaterThanOrEqual(5);
  for (const { video, poster } of demos) {
    expect(statSync(`public${video}`).size, video).toBeLessThan(1_500_000);
    expect(existsSync(`public${poster}`), poster).toBe(true);
  }
});

test("Mood Clock follows the visitor's hour, and its demo asks nothing of other sites", () => {
  expect([2, 6, 12, 17, 22].map(clockTheme)).toEqual(["night", "dawn", "day", "dusk", "night"]);
  expect([8, 13, 18, 23].map(greeting)).toEqual(["Good Morning", "Good Afternoon", "Good Evening", "Good Night"]);
  expect(readFileSync("public/demos/mood-clock/index.html", "utf8")).not.toMatch(/https?:\/\//);
});

test("the Mood Clock demo shows the current time", async ({ page }) => {
  await page.goto("/demos/mood-clock/index.html");
  const now = await page.evaluate(() => { const d = new Date(); return [(d.getHours() % 12 || 12) * 60 + d.getMinutes()]; });
  const [h, m] = (await page.locator("#time").innerText()).split(/[: ]/).map(Number);
  expect(Math.abs(h * 60 + m - now[0])).toBeLessThanOrEqual(1);
});
