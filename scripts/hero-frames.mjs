// Turns the PNG frames from scripts/blender/hero-sequence.py into what the home page loads:
// the scroll-driven WebP sequence and the looping video for phones and slow connections.
// Usage: node scripts/hero-frames.mjs <png-dir>
// Needs ffmpeg. The output is cached for a year, so raise VERSION here and
// the paths in components/hero/hero.tsx and app/page.tsx whenever the frames change.
import { execFileSync } from "node:child_process";
import { mkdir, readdir, stat } from "node:fs/promises";
import { cpus } from "node:os";
import path from "node:path";
import sharp from "sharp";

const VERSION = "v1";
const source = process.argv[2];
if (!source) throw new Error("Usage: node scripts/hero-frames.mjs <png-dir>");

const frames = `public/images/hero-${VERSION}`;
const video = `public/videos/hero-${VERSION}.mp4`;
await mkdir(frames, { recursive: true });

const names = (await readdir(source)).filter((name) => /^frame_\d{6}\.png$/.test(name)).sort();
if (names.length !== 300) throw new Error(`Expected 300 frames, found ${names.length}`);

let bytes = 0;
const queue = [...names];
await Promise.all(Array.from({ length: Math.max(2, cpus().length - 2) }, async () => {
  for (let name = queue.shift(); name; name = queue.shift()) {
    const out = path.join(frames, name.replace(".png", ".webp"));
    await sharp(path.join(source, name)).webp({ quality: 84, effort: 6, smartSubsample: true }).toFile(out);
    bytes += (await stat(out)).size;
  }
}));

execFileSync("ffmpeg", [
  "-v", "error", "-y", "-framerate", "30", "-i", path.join(source, "frame_%06d.png"),
  "-c:v", "libx264", "-preset", "veryslow", "-crf", "21", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", video,
]);
console.log(`${names.length} frames ${(bytes / 1e6).toFixed(2)} MB, video ${((await stat(video)).size / 1e3).toFixed(0)} KB`);
