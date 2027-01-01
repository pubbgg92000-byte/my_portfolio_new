// Takes the opening and closing pictures of the home page, and the views on the smaller pages, from the live scene, so picture and scene match.
// The views exist in development only: npm run dev, then: node scripts/drive-stills.mjs http://localhost:3000 [part of a name]
// A changed picture needs a new number, here and in components/site/drive/drive.tsx.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
const { chromium } = createRequire(import.meta.url)("@playwright/test");
const site = process.argv[2] ?? "http://localhost:3000", out = "public/images/site/";
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu"] });
// The drive does not start below 600 px of height, so the low, wide views are taken large and made smaller.
// name, width, height, scale, widths, view ("entry" or camera x,y,z, look-at x,y,z, lens), stop whose light and traffic it has
const shots = [
  ["drive-open-v1", 1440, 810, 2, [1920, 1200], "entry", 0], ["drive-open-tall-v1", 430, 932, 2, [860], "entry", 0],
  ["drive-lake-v1", 1440, 900, 2, [1920, 1200], "86,-6.2,-74,24,17,120,46", 0], ["drive-lake-tall-v1", 430, 932, 2, [860], "70,-6.2,-50,-4,13,120,66", 0],
  ["view-bridge-v1", 1984, 601, 1, [1920, 960], "0,8,34,0,17,150,40", 1], ["view-street-v1", 1984, 601, 1, [1920, 960], "-3,4.4,250,7,6.4,300,38", 2],
  ["view-gantry-v2", 1984, 601, 1, [1920, 960], "23,4.6,352,26,7,384,34", 3], ["view-morning-v1", 1984, 601, 1, [1920, 960], "-4,5,1185,3,6,1260,34", 11],
  ["view-shore-v1", 1984, 601, 1, [1920, 960], "92,-4.5,-88,20,15,120,33", 0],
].filter(([name]) => !process.argv[3] || name.includes(process.argv[3]));
for (const [name, width, height, scale, widths, view, stop] of shots) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale }), png = `${process.env.TMPDIR ?? "/tmp"}/${name}.png`;
  await page.goto(site); await page.waitForSelector(".drive[data-drive=live]", { timeout: 60000 });
  await page.addStyleTag({ content: ".site-header, .drive-scrim, .route, .stop, .drive picture, nextjs-portal { visibility: hidden !important; }" });
  await page.evaluate(([from, i]) => {
    document.querySelector(".drive canvas").dataset.view = from;
    const box = document.querySelectorAll("[data-stop]")[i].getBoundingClientRect(); if (i) scrollTo({ top: box.top + (box.height - innerHeight) / 2, behavior: "instant" });
  }, [view, stop]);
  await page.waitForTimeout(2500); await page.screenshot({ path: png });
  for (const w of widths) execFileSync("python3", ["-c", "import sys;from PIL import Image;i=Image.open(sys.argv[1]).convert('RGB');w=int(sys.argv[3]);i.resize((w,round(i.height*w/i.width)),Image.LANCZOS).save(sys.argv[2],quality=78,method=6)", png, `${out}${name}${w === widths[0] ? "" : `-${w}`}.webp`, String(w)]);
  await page.close();
}
await browser.close();
