// Takes the opening and closing pictures of the home page from the live scene, so picture and scene match.
// The lake view exists in development only: npm run dev, then: node scripts/drive-stills.mjs http://localhost:3000
// A changed picture needs a new number, here and in components/site/drive/drive.tsx.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
const { chromium } = createRequire(import.meta.url)("@playwright/test");
const site = process.argv[2] ?? "http://localhost:3000", out = "public/images/site/";
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu"] });
const shots = [
  ["drive-start-v1", 1440, 810, 2, [1920, 1200]], ["drive-start-tall-v1", 430, 932, 2, [860]],
  ["drive-lake-v1", 1440, 900, 2, [1920, 1200], "86,-6.2,-74,24,17,120,46"], ["drive-lake-tall-v1", 430, 932, 2, [860], "70,-6.2,-50,-4,13,120,66"],
];
for (const [name, width, height, scale, widths, view] of shots) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale }), png = `${process.env.TMPDIR ?? "/tmp"}/${name}.png`;
  await page.goto(site); await page.waitForSelector(".drive[data-drive=live]", { timeout: 60000 });
  await page.addStyleTag({ content: ".site-header, .drive-scrim, .route, .stop, .drive picture, nextjs-portal { visibility: hidden !important; }" });
  if (view) await page.evaluate((from) => { document.querySelector(".drive canvas").dataset.view = from; }, view);
  await page.waitForTimeout(2500); await page.screenshot({ path: png });
  for (const w of widths) execFileSync("python3", ["-c", "import sys;from PIL import Image;i=Image.open(sys.argv[1]).convert('RGB');w=int(sys.argv[3]);i.resize((w,round(i.height*w/i.width)),Image.LANCZOS).save(sys.argv[2],quality=78,method=6)", png, `${out}${name}${w === widths[0] ? "" : `-${w}`}.webp`, String(w)]);
  await page.close();
}
await browser.close();
