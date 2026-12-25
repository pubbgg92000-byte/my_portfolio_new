/** One canvas atlas and one quad mesh for every sign, plaque and text board in a room (a single draw call). */
import { BufferGeometry, CanvasTexture, Float32BufferAttribute, SRGBColorSpace } from "three";
import { experiments, projects } from "@/content/projects/projects";
import { profile } from "@/content/profile";
import { DOOR_SIGNS, FRAMES, PEDESTALS, type Frame, room } from "./mansion-derive";
import type { WallNote } from "./guestbook-store";
import { FLOOR_GUIDE, FLOOR_NAMES, roomSummary, roomWork } from "./mansion-guide";
import { museumObject } from "./mansion-objects";
import type { Room } from "./mansion-rooms";
import { isPhone } from "./quality";
import { bodyFont, displayFont, releaseCanvas } from "./textures";

export type LabelItem = {
  w: number; h: number; x: number; y: number; z: number; rotY: number;
  draw: (c: CanvasRenderingContext2D, w: number, h: number) => void;
  frame?: Frame;
  /** Extra texture detail for small print. */
  sharp?: number;
};

const INK = "#17232b", CREAM = "#f3e6c8", GOLD = "#e0b46a", GREEN = "#194b48";

function lines(c: CanvasRenderingContext2D, w: number, h: number, bg: string, rows: [string, number, string, number, number?][], border = GOLD) {
  c.fillStyle = bg; c.fillRect(0, 0, w, h);
  if (border) { c.strokeStyle = border; c.lineWidth = Math.max(2, h * 0.018); c.strokeRect(h * 0.03, h * 0.03, w - h * 0.06, h - h * 0.06); }
  const scale = h / 100;
  const total = rows.reduce((s, [, size]) => s + size * scale * 1.25, 0);
  let y = (h - total) / 2;
  c.textAlign = "center"; c.textBaseline = "top";
  for (const [text, size, color, weight, spacing = 0] of rows) {
    const px = size * scale;
    const family = weight >= 600 ? displayFont() : bodyFont();
    c.letterSpacing = `${spacing * scale}px`;
    c.font = `${weight} ${px}px ${family}`;
    const fit = Math.min(1, (w * 0.9) / Math.max(1, c.measureText(text).width));
    c.font = `${weight} ${Math.floor(px * fit)}px ${family}`;
    c.fillStyle = color;
    c.fillText(text, w / 2, y);
    y += px * 1.25;
  }
}

/** Floor guide: the rooms with work on every storey, the current one marked. The text shrinks to fit as rooms are added. */
function drawGuide(c: CanvasRenderingContext2D, w: number, h: number, here: number) {
  c.fillStyle = INK; c.fillRect(0, 0, w, h);
  c.strokeStyle = GOLD; c.lineWidth = w * 0.008; c.strokeRect(w * 0.025, w * 0.025, w * 0.95, h - w * 0.05);
  c.textAlign = "left"; c.textBaseline = "top";
  const left = w * 0.08, wide = w * 0.84;
  /** Lays the guide out with `u` as its unit of size and returns where the text ends. */
  const layout = (u: number, paint: boolean) => {
    const font = (size: number, weight: number) => { c.font = `${weight} ${Math.floor(u * size)}px ${weight >= 700 ? displayFont() : bodyFont()}`; };
    const write = (text: string, y: number, size: number, color: string, weight: number) => {
      if (!paint) return;
      font(size, weight);
      font(size * Math.min(1, wide / Math.max(1, c.measureText(text).width)), weight);
      c.fillStyle = color; c.fillText(text, left, y);
    };
    write("FLOOR GUIDE", w * 0.07, 0.075, CREAM, 700);
    let y = w * 0.07 + u * 0.11;
    for (const { floor, work, other } of [...FLOOR_GUIDE].reverse()) {
      if (floor === here && paint) { c.fillStyle = GREEN; c.fillRect(w * 0.05, y - u * 0.013, w * 0.9, u * 0.068); }
      write(FLOOR_NAMES[floor].toUpperCase() + (floor === here ? "  ·  YOU ARE HERE" : ""), y, 0.044, GOLD, 700);
      y += u * 0.074;
      for (const { name, work: what } of work) { write(`${name}  —  ${what}`, y, 0.034, CREAM, 500); y += u * 0.049; }
      // The other rooms wrap onto as many lines as they need.
      font(0.03, 500);
      const rows = other.length ? [work.length ? "Also: " : ""] : [];
      other.forEach((name, i) => {
        const next = name + (i < other.length - 1 ? ", " : "");
        if (c.measureText(rows[rows.length - 1] + next).width > wide) rows.push("");
        rows[rows.length - 1] += next;
      });
      for (const row of rows) { write(row, y, 0.03, "#b9c6cc", 500); y += u * 0.043; }
      y += u * 0.02;
    }
    return y;
  };
  let unit = w;
  while (unit > w * 0.4 && layout(unit, false) > h - w * 0.045) unit *= 0.97;
  layout(unit, true);
}

/** Guestbook wall: the newest notes as paper cards, or an invitation while there are none. */
function drawGuestbook(c: CanvasRenderingContext2D, w: number, h: number, notes: WallNote[]) {
  lines(c, w, h, GREEN, [], GOLD);
  c.textAlign = "center"; c.textBaseline = "top";
  c.fillStyle = CREAM; c.font = `700 ${Math.floor(h * 0.1)}px ${displayFont()}`; c.fillText("GUESTBOOK", w / 2, h * 0.09);
  c.fillStyle = "#f0d9a8"; c.font = `600 ${Math.floor(h * 0.055)}px ${bodyFont()}`; c.fillText("Press E or click to leave a note", w / 2, h * 0.84);
  const shown = notes.slice(0, 3);
  const cards = shown.length ? shown : [{ name: "", note: "No notes yet. Yours could be the first.", date: "" }];
  const cw = shown.length > 1 ? w * 0.28 : w * 0.5, ch = h * 0.54, gap = w * 0.025;
  c.textAlign = "left";
  cards.forEach((card: WallNote, i) => {
    const x = w / 2 - (cards.length * cw + (cards.length - 1) * gap) / 2 + i * (cw + gap), y = h * 0.25, pad = h * 0.035;
    c.fillStyle = "#fbf7ee"; c.fillRect(x, y, cw, ch);
    // Smaller writing until the note fits above the name.
    for (let size = h * 0.065; ; size *= 0.92) {
      c.font = `500 ${Math.floor(size)}px ${bodyFont()}`;
      const rows = wrap(c, card.note, cw - pad * 2);
      if (rows.length * size * 1.25 > ch * 0.7 && size > h * 0.022) continue;
      c.fillStyle = INK; rows.forEach((row, n) => c.fillText(row, x + pad, y + pad + n * size * 1.25));
      break;
    }
    if (card.waiting) { c.fillStyle = "#8a2f1c"; c.font = `600 ${Math.floor(h * 0.03)}px ${bodyFont()}`; c.fillText("Waiting for approval", x + pad, y + ch - h * 0.09, cw - pad * 2); }
    c.fillStyle = "#4a5358"; c.font = `700 ${Math.floor(h * 0.04)}px ${bodyFont()}`; c.fillText(card.name, x + pad, y + ch - h * 0.055, cw - pad * 2);
  });
}
/** Splits text into rows no wider than `wide`; words longer than a row are cut. */
function wrap(c: CanvasRenderingContext2D, text: string, wide: number) {
  const rows = [""];
  for (const word of text.split(" ")) {
    const last = rows[rows.length - 1];
    if (!last || c.measureText(`${last} ${word}`).width <= wide) rows[rows.length - 1] = last ? `${last} ${word}` : word;
    else rows.push(word);
    while (c.measureText(rows[rows.length - 1]).width > wide && rows[rows.length - 1].length > 1) {
      const long = rows.pop()!;
      let cut = long.length - 1;
      while (cut > 1 && c.measureText(long.slice(0, cut)).width > wide) cut--;
      rows.push(long.slice(0, cut), long.slice(cut));
    }
  }
  return rows;
}

/** Rows of text (size in 1/100 of the card height) for each exhibit kind. */
function cardFor(f: Frame, notes: WallNote[]): { item: Omit<LabelItem, "x" | "y" | "z" | "rotY">; offY: number } | null {
  const ex = f.exhibit;
  const nx = Math.sin(f.rotY), nz = Math.cos(f.rotY);
  void nx; void nz;
  switch (ex.kind) {
    case "project": {
      const p = projects.find((q) => q.slug === ex.slug); if (!p) return null;
      return { offY: -f.h / 2 - 0.6, item: { w: Math.min(f.w, 4.6), h: 0.78, frame: f, draw: (c, w, h) => lines(c, w, h, INK, [[p.title.toUpperCase(), 30, CREAM, 700, 2], [`${p.category} · ${p.year}`, 17, "#b9c6cc", 500]]) } };
    }
    case "experiment": {
      const e = experiments.find((q) => q.slug === ex.slug); if (!e) return null;
      if (e.image || e.live) return { offY: -f.h / 2 - 0.55, item: { w: Math.min(f.w, 4), h: 0.72, frame: f, draw: (c, w, h) => lines(c, w, h, INK, [[e.title.toUpperCase(), 34, CREAM, 700, 2], [e.category, 21, "#b9c6cc", 500]]) } };
      return { offY: 0, item: { w: f.w, h: f.h, frame: f, draw: (c, w, h) => lines(c, w, h, GREEN, [[e.category.toUpperCase(), 9, GOLD, 600, 2], [e.title, 17, CREAM, 700], [e.technologies.slice(0, 3).join("  ·  "), 9, CREAM, 500]]) } };
    }
    case "skill": {
      const g = profile.skillGroups[ex.index]; if (!g) return null;
      return { offY: 0, item: { w: f.w, h: f.h, frame: f, draw: (c, w, h) => lines(c, w, h, INK, [[g.title.toUpperCase(), 11, CREAM, 700, 3], ...g.items.slice(0, 7).map((i): [string, number, string, number] => [i, 7, "#d5dee2", 500])]) } };
    }
    case "journey": {
      const s = profile.journey[ex.index]; if (!s) return null;
      return { offY: 0, item: { w: f.w, h: f.h, frame: f, draw: (c, w, h) => lines(c, w, h, "#f4ecdc", [[s.period, 11, "#c4492f", 700, 3], [s.title, 14, INK, 700], [s.detail.length > 60 ? `${s.detail.slice(0, 60)}…` : s.detail, 7, "#4a5358", 500]], "#c4492f") } };
    }
    case "contact":
      return { offY: 0, item: { w: f.w, h: f.h, frame: f, draw: (c, w, h) => lines(c, w, h, "#c4492f", [["LET’S BUILD SOMETHING", 13, "#fff6e8", 700, 2], [profile.email, 8.5, "#ffe2c4", 600]], "#ffe2c4") } };
    case "resume":
      return { offY: 0, item: { w: f.w, h: f.h, frame: f, draw: (c, w, h) => {
        c.fillStyle = INK; c.fillRect(0, 0, w, h);
        const pw = w * 0.74, ph = h * 0.7, px = (w - pw) / 2, py = h * 0.07;
        c.fillStyle = "#fbf7ee"; c.fillRect(px, py, pw, ph);
        c.fillStyle = GREEN; c.fillRect(px, py, pw, ph * 0.16);
        c.fillStyle = "#ddd5c4";
        for (let i = 0; i < 9; i++) c.fillRect(px + pw * 0.1, py + ph * (0.24 + i * 0.075), pw * (i % 3 === 2 ? 0.5 : 0.8), ph * 0.022);
        c.textAlign = "center"; c.textBaseline = "top"; c.fillStyle = CREAM;
        c.font = `700 ${Math.floor(ph * 0.07)}px ${displayFont()}`; c.fillText(profile.name.toUpperCase(), w / 2, py + ph * 0.045, pw * 0.9);
        c.fillStyle = GOLD; c.font = `700 ${Math.floor(h * 0.055)}px ${displayFont()}`; c.fillText("RÉSUMÉ", w / 2, h * 0.8);
        c.fillStyle = CREAM; c.font = `500 ${Math.floor(h * 0.036)}px ${bodyFont()}`; c.fillText("Click to open the PDF", w / 2, h * 0.9);
      } } };
    case "board":
      return { offY: 0, item: { w: f.w, h: f.h, frame: f, draw: (c, w, h) => lines(c, w, h, ex.accent === "#c9a45c" ? "#26323a" : INK, ex.lines.map(([t, s], i): [string, number, string, number, number?] => [t, (s ?? 24) / 5.4, i === 0 ? CREAM : "#d5dee2", i === 0 ? 700 : 500, i === 0 ? 3 : 0]), ex.accent ?? GOLD) } };
    case "guide":
      return { offY: 0, item: { w: f.w, h: f.h, frame: f, sharp: 2, draw: (c, w, h) => drawGuide(c, w, h, f.floor) } };
    case "guestbook":
      return { offY: 0, item: { w: f.w, h: f.h, frame: f, sharp: 1.4, draw: (c, w, h) => drawGuestbook(c, w, h, notes) } };
    case "screen":
      return { offY: 0, item: { w: f.w, h: f.h, frame: f, draw: (c, w, h) => {
        const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, "#0f1d27"); g.addColorStop(1, "#24394a");
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        c.fillStyle = "rgba(255,226,166,.9)"; c.beginPath(); c.moveTo(w * 0.46, h * 0.32); c.lineTo(w * 0.46, h * 0.52); c.lineTo(w * 0.6, h * 0.42); c.fill();
        c.textAlign = "center"; c.textBaseline = "top"; c.fillStyle = CREAM;
        c.font = `700 ${Math.floor(h * 0.09)}px ${displayFont()}`; c.fillText(ex.title, w / 2, h * 0.6);
        c.fillStyle = GOLD; c.font = `500 ${Math.floor(h * 0.05)}px ${bodyFont()}`; c.fillText(ex.caption ?? "", w / 2, h * 0.74);
      } } };
    case "painting":
      // The same painting can hang in several rooms. Only the first carries its name.
      if (FRAMES.find((o) => o.exhibit.kind === "painting" && o.exhibit.src === ex.src) !== f) return null;
      return { offY: -f.h / 2 - 0.5, item: { w: 3.2, h: 0.62, frame: f, draw: (c, w, h) => lines(c, w, h, INK, [[ex.title, 14, CREAM, 700, 2], [ex.artist, 12, "#b9c6cc", 500]]) } };
    case "image": case "model":
      return { offY: -f.h / 2 - 0.55, item: { w: Math.min(Math.max(f.w, 3), 5.4), h: 0.9, frame: f, draw: (c, w, h) => lines(c, w, h, INK, [[ex.title, 20, CREAM, 700, 2], [ex.caption ?? "", 14, "#b9c6cc", 500]]) } };
  }
}

/** Doors get a sign when it helps someone find the work or the stairs. The name of every room is on the HUD and the map. */
const signed = (to: Room) => !!(roomWork(to) || to.blurb);

export function labelItemsFor(roomId: string, notes: WallNote[] = []): LabelItem[] {
  const items: LabelItem[] = [];
  for (const s of DOOR_SIGNS) {
    if (s.room !== roomId || !signed(room(s.to))) continue;
    const inside = roomSummary(room(s.to));
    const w = Math.min(4.4, 0.8 + Math.max(s.text.length * 0.17, (inside?.length ?? 0) * 0.11));
    // The second line makes the sign taller; its lower edge stays clear of the door.
    items.push(inside
      ? { w, h: 0.86, x: s.x, y: s.y + 0.12, z: s.z, rotY: s.rotY, draw: (c, cw, ch) => lines(c, cw, ch, GREEN, [[s.text.toUpperCase(), 32, CREAM, 700, 2], [inside, 23, "#f0d9a8", 500]], GOLD) }
      : { w, h: 0.62, x: s.x, y: s.y, z: s.z, rotY: s.rotY, draw: (c, cw, ch) => lines(c, cw, ch, GREEN, [[s.text.toUpperCase(), 40, CREAM, 700, 2]], GOLD) });
  }
  for (const f of FRAMES) {
    if (f.room !== roomId) continue;
    const card = cardFor(f, notes);
    if (!card) continue;
    const nx = Math.sin(f.rotY), nz = Math.cos(f.rotY);
    const out = f.exhibit.kind === "project" || f.exhibit.kind === "image" || f.exhibit.kind === "painting" || f.exhibit.kind === "model" ? 0.05 : 0.06;
    items.push({ ...card.item, x: f.x + nx * out, y: f.y + card.offY, z: f.z + nz * out, rotY: f.rotY });
  }
  // A brass-edged plate on the front and back of every pedestal.
  for (const p of PEDESTALS) {
    if (p.room !== roomId) continue;
    const { title, theme } = museumObject(p.object);
    for (const side of [1, -1]) items.push({ w: 0.62, h: 0.4, x: p.x, y: p.y + 0.6, z: p.z + side * 0.375, rotY: side > 0 ? 0 : Math.PI,
      draw: (c, w, h) => lines(c, w, h, GREEN, [[theme.toUpperCase(), 21, CREAM, 700, 1], [title, 15, GOLD, 500]]) });
  }
  return items;
}

export function buildLabelSheet(items: LabelItem[]) {
  if (!items.length) return null;
  const SIZE = isPhone() ? 1024 : 2048;
  let ppm = isPhone() ? 110 : 190;
  let placed: { x: number; y: number; w: number; h: number }[] = [];
  for (let attempt = 0; attempt < 8; attempt++) {
    placed = []; let cx = 0, cy = 0, rowH = 0, ok = true;
    for (const it of items) {
      const w = Math.ceil(it.w * ppm * (it.sharp ?? 1)), h = Math.ceil(it.h * ppm * (it.sharp ?? 1));
      if (cx + w > SIZE) { cx = 0; cy += rowH + 2; rowH = 0; }
      if (cy + h > SIZE) { ok = false; break; }
      placed.push({ x: cx, y: cy, w, h }); cx += w + 2; rowH = Math.max(rowH, h);
    }
    if (ok) break;
    ppm *= 0.8;
  }
  const canvas = document.createElement("canvas");
  // Only as tall as the signs need: a full sheet takes 21 MB of graphics memory.
  const HEIGHT = Math.min(SIZE, Math.ceil(Math.max(...placed.map((p) => p.y + p.h)) / 64) * 64);
  canvas.width = SIZE; canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d")!;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  items.forEach((it, i) => {
    const p = placed[i]; if (!p) return;
    ctx.save(); ctx.translate(p.x, p.y); ctx.beginPath(); ctx.rect(0, 0, p.w, p.h); ctx.clip();
    it.draw(ctx, p.w, p.h); ctx.restore();
    const cos = Math.cos(it.rotY), sin = Math.sin(it.rotY);
    const rx = cos, rz = -sin, nx = sin, nz = cos;
    const base = pos.length / 3;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      pos.push(it.x + rx * sx * it.w / 2, it.y + sy * it.h / 2, it.z + rz * sx * it.w / 2); nor.push(nx, 0, nz);
    }
    const u0 = p.x / SIZE, u1 = (p.x + p.w) / SIZE, v1 = 1 - p.y / HEIGHT, v0 = 1 - (p.y + p.h) / HEIGHT;
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(nor, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(idx);
  geometry.computeBoundingSphere();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  releaseCanvas(texture);
  return { geometry, texture, items };
}
