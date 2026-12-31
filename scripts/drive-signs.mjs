// Paints the shop signs and road boards of the home page drive into two pictures.
// Run on a Mac (it uses the installed Kohinoor Telugu face): node scripts/drive-signs.mjs
// A changed picture needs a new number, here and in components/site/drive/city.ts.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const { chromium } = createRequire(import.meta.url)("@playwright/test");
const font = readFileSync("components/site/fonts/archivo-site-v1.woff2").toString("base64");

/** Trades, not businesses: no real shop is named. */
const shops = [
  ["టీ స్టాల్", "Tea Stall", "#f3b52b", "#7a1410"], ["కిరాణా", "Kirana & General", "#0d5c3f", "#fff4cf"], ["పుస్తకాలు", "Books", "#173a6b", "#ffffff"], ["టిఫిన్స్", "Tiffins", "#c5281c", "#ffe9a8"],
  ["బిర్యానీ", "Biryani", "#f7efe0", "#a3190f"], ["మందులు", "Medical", "#ffffff", "#0a7a4b"], ["టైలర్", "Tailor", "#5a2350", "#ffd9ef"], ["మొబైల్స్", "Mobiles", "#0f6f86", "#ffffff"],
  ["పూలు", "Flowers", "#ffd34d", "#1c5a2a"], ["స్వీట్స్", "Sweets", "#d9482b", "#ffffff"], ["జ్యూస్", "Fresh Juice", "#1d7f46", "#ffef9a"], ["బేకరీ", "Bakery", "#f4e3c4", "#5b2a12"],
  ["సైకిళ్లు", "Cycles", "#1f4fa0", "#ffd447"], ["హార్డ్‌వేర్", "Hardware", "#e7e4da", "#1f2c3a"], ["చీరలు", "Sarees", "#8c1238", "#ffd9a0"], ["ఫోటో", "Photo Studio", "#141a26", "#ffc861"],
];
const boards = [
  ["Systems", "Layouts", "Components", "Tests", "Automation"],
  ["Team and client work", "టీమ్ పని"],
  ["Independent builds", "సొంత పని"],
];
const arrow = `<svg viewBox="0 0 40 40"><path d="M20 4v28M8 21l12 12 12-12" fill="none" stroke="#fff" stroke-width="5"/></svg>`;
const html = `<style>
@font-face{font-family:A;src:url(data:font/woff2;base64,${font});font-weight:400 620;font-stretch:100% 114%}
*{box-sizing:border-box;margin:0}body{font-family:A;font-weight:620;font-stretch:112%}
#shops{width:1024px;height:1024px;display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:128px}
#shops div{display:flex;align-items:center;justify-content:center;gap:22px;padding:0 20px;white-space:nowrap;overflow:hidden;box-shadow:inset 0 0 0 5px currentColor,inset 0 0 0 9px var(--g)}
#shops b{font:700 58px/1.3 "Kohinoor Telugu"}#shops i{font-style:normal;font-size:33px;letter-spacing:-.01em}
#boards{width:2048px;height:1024px;display:grid;grid-template-rows:repeat(3,320px);gap:32px;background:#07553d;color:#fff}
#boards>div{display:flex;padding:14px}#boards section{flex:1;border:6px solid #fff;border-radius:22px;margin:0 5px;display:flex;align-items:center;justify-content:center;gap:40px;white-space:nowrap}
#boards .five section{flex-direction:column;gap:22px;font-size:49px;letter-spacing:-.03em}#boards svg{width:92px;height:92px}
#boards .one{font-size:126px;letter-spacing:-.045em}#boards .one b{font:600 100px/1.2 "Kohinoor Telugu"}#boards .one section{gap:70px}
</style>
<div id="shops">${shops.map(([te, en, ground, ink]) => `<div style="background:${ground};--g:${ground};color:${ink}"><b>${te}</b><i>${en}</i></div>`).join("")}</div>
<div id="boards">${boards.map((row, i) => i ? `<div class="one"><section>${row[0]}<b>${row[1]}</b></section></div>` : `<div class="five">${row.map((word) => `<section>${word}${arrow}</section>`).join("")}</div>`).join("")}</div>`;
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 2048, height: 2048 } });
await page.setContent(html); await page.evaluate(() => document.fonts.ready);
for (const [id, name] of [["shops", "drive-shops-v1"], ["boards", "drive-boards-v1"]]) {
  const png = `${process.env.TMPDIR ?? "/tmp"}/${name}.png`;
  await page.locator(`#${id}`).screenshot({ path: png });
  execFileSync("python3", ["-c", "import sys;from PIL import Image;Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2],quality=84,method=6)", png, `public/images/site/${name}.webp`]);
}
await browser.close();
