// Records short, silent loops of the public project sites for the screens in the 3D mansion.
// node scripts/record-demos.mjs [slug...]   (needs Chrome, ffmpeg and cwebp; writes public/videos/demos/<slug>-v1.mp4 and a poster)
// It only looks, scrolls and turns the camera. It never signs in, uploads or submits anything.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const W = 1280, H = 720, OUT = process.env.OUT ?? "public/videos/demos";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Scroll smoothly through `distance` pixels. */
const scroll = async (page, distance, ms) => {
  await page.evaluate(([d, ms]) => new Promise((done) => {
    document.documentElement.style.scrollBehavior = "auto";
    const from = scrollY, start = performance.now(), k = (t) => t * t * (3 - 2 * t);
    const step = (now) => { const t = Math.min(1, (now - start) / ms); scrollTo(0, from + d * k(t)); if (t < 1) requestAnimationFrame(step); else done(); };
    requestAnimationFrame(step);
  }), [distance, ms]);
};
/** Turn the mouse wheel evenly, for pages that animate on scroll. */
const wheel = async (page, distance, ms) => {
  const n = Math.round(ms / 40);
  await page.mouse.move(W / 2, H / 2);
  for (let i = 0; i < n; i++) { await page.mouse.wheel(0, distance / n); await wait(40); }
};
/** A time zone where it is about ten in the morning now, for sites whose sky follows the clock. */
const morning = () => { let off = 10 - new Date().getUTCHours(); if (off > 14) off -= 24; if (off < -12) off += 24; return `Etc/GMT${off > 0 ? "-" : "+"}${Math.abs(off)}`; };
const click = async (page, name) => { await page.getByText(name).first().click({ timeout: 3000 }).catch(() => {}); };

/** `ready` runs before the recording starts and `show` is what gets recorded. */
const DEMOS = {
  "forest-life": { url: "https://forest-life-rho.vercel.app/", ready: async () => { await wait(13000); }, show: async (p) => { await wait(900); await wheel(p, 3000, 8500); await wait(500); } },
  "3d-animal-world": { url: "https://moosetrialglb.vercel.app/", morning: true, ready: async (p) => { await p.waitForFunction(() => !/Preparing|Loading/i.test(document.body.innerText), null, { timeout: 45000 }); await wait(4000); }, show: async (p) => { await wait(9500); } },
  "interview-coach": { url: "https://interviewtrainer-nu.vercel.app/", ready: async () => { await wait(1500); }, show: async (p) => { await wait(1200); await click(p, "Use the frontend developer sample instead"); await wait(2000); await scroll(p, 420, 2200); await wait(1300); await scroll(p, -420, 1600); await wait(500); } },
  "sculpt-verse": { url: "https://sculpt-verse.vercel.app/", ready: async () => { await wait(3000); }, show: async (p) => { await wait(1500); await scroll(p, 720, 1800); await wait(900); await scroll(p, 760, 1800); await wait(900); await scroll(p, 800, 1800); await wait(900); } },
  "pro-shoot": { url: "https://proshoot-gamma.vercel.app/", ready: async () => { await wait(5000); }, show: async (p) => { await wait(1500); await scroll(p, 720, 1800); await wait(900); await scroll(p, 760, 1800); await wait(900); await scroll(p, 800, 1800); await wait(900); } },
};

const wanted = process.argv.slice(2), slugs = wanted.length ? wanted : Object.keys(DEMOS);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu"] });
for (const slug of slugs) {
  const demo = DEMOS[slug];
  if (!demo) { console.log(`unknown: ${slug}`); continue; }
  const page = await browser.newPage({ viewport: { width: W, height: H }, ...(demo.morning && { timezoneId: morning() }) }), dir = mkdtempSync(join(tmpdir(), "demo-"));
  try {
    await page.goto(demo.url, { waitUntil: "domcontentloaded", timeout: 30000 });
    await demo.ready(page);
    const cdp = await page.context().newCDPSession(page), frames = [];
    cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
      const file = join(dir, `${frames.length}.jpg`.padStart(9, "0"));
      writeFileSync(file, Buffer.from(data, "base64")); frames.push({ file, at: metadata.timestamp });
      cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    });
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
    await demo.show(page);
    await cdp.send("Page.stopScreencast"); await wait(200);
    const list = frames.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.01, (frames[i + 1]?.at ?? f.at + 0.3) - f.at).toFixed(4)}`).join("\n");
    writeFileSync(join(dir, "list.txt"), `${list}\nfile '${frames.at(-1).file}'\n`);
    const mp4 = join(OUT, `${slug}-v1.mp4`);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "list.txt"), "-vf", "fps=30,scale=960:540:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", process.env.CRF ?? "28", "-movflags", "+faststart", "-an", mp4]);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", "0.1", "-i", mp4, "-frames:v", "1", join(dir, "poster.png")]);
    execFileSync("cwebp", ["-quiet", "-q", "78", join(dir, "poster.png"), "-o", join(OUT, `${slug}-v1.webp`)]);
    console.log(`${slug}: ${frames.length} frames, ${(frames.at(-1).at - frames[0].at).toFixed(1)} s`);
  } catch (error) { console.log(`${slug}: ${error.message.slice(0, 140)}`); }
  rmSync(dir, { recursive: true, force: true });
  await page.close();
}
await browser.close();
