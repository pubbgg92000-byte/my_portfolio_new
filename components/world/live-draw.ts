/** Small live demos drawn on a canvas: the same pictures hang in the mansion and open in the detail panel. */
export type LiveDemo = "mood-clock" | "snowdesk" | "openflow";
type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const FONT = "Inter, -apple-system, 'Segoe UI', sans-serif";
const pad = (n: number) => String(n).padStart(2, "0");
/** Repeatable scatter in 0..1. */
const rnd = (i: number, k = 1) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
const text = (c: Ctx, s: string, x: number, y: number, size: number, color: string, weight = 500, align: CanvasTextAlign = "center") => {
  c.font = `${weight} ${size}px ${FONT}`; c.fillStyle = color; c.textAlign = align; c.textBaseline = "middle"; c.fillText(s, x, y);
};
const round = (c: Ctx, x: number, y: number, w: number, h: number, r: number, color: string) => { c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const disc = (c: Ctx, x: number, y: number, r: number, color: string) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const clockText = (now: Date) => `${pad(now.getHours() % 12 || 12)}:${pad(now.getMinutes())}`;

/* ------------------------------ Mood Clock ------------------------------ */
/** Themes from the app itself, picked by the hour. */
const THEMES = {
  dawn: { name: "Himalayan Dawn", bg: "#F2BFA0", ink: "#2A1810", soft: "#7A4A30", accent: "#C45A2E" },
  day: { name: "Living Sky", bg: "#9CD8FF", ink: "#0A1A2A", soft: "#3A5A78", accent: "#E68A28" },
  dusk: { name: "Amber Windmill Sunset", bg: "#F2CC94", ink: "#2A1408", soft: "#8A4828", accent: "#D26A24" },
  night: { name: "Moonlit Forest", bg: "#0A1018", ink: "#D4E0EC", soft: "#5A6E88", accent: "#B0C2E0" },
} as const;
export const clockTheme = (hour: number): keyof typeof THEMES => hour >= 19 || hour < 5 ? "night" : hour < 9 ? "dawn" : hour < 16 ? "day" : "dusk";
export const greeting = (hour: number) => hour < 12 ? "Good Morning" : hour < 17 ? "Good Afternoon" : hour < 22 ? "Good Evening" : "Good Night";
const MESSAGES = ["Good work compounds quietly.", "Stay gentle. Stay steady.", "Make the next minute beautiful.", "Small progress still counts.", "Peace over hurry."];

function moodClock(c: Ctx, w: number, h: number, t: number, now: Date) {
  const key = clockTheme(now.getHours()), th = THEMES[key], night = key === "night", s = h / 576;
  const sky = c.createLinearGradient(0, 0, 0, h);
  if (night) { sky.addColorStop(0, "#050a12"); sky.addColorStop(1, "#1d2b40"); } else { sky.addColorStop(0, th.bg); sky.addColorStop(1, "#fff4e2"); }
  c.fillStyle = sky; c.fillRect(0, 0, w, h);
  if (night) for (let i = 0; i < 60; i++) { c.globalAlpha = .35 + .6 * Math.abs(Math.sin(t * .8 + i)); disc(c, rnd(i) * w, rnd(i, 2) * h * .6, (1 + rnd(i, 3) * 1.6) * s, th.accent); }
  c.globalAlpha = 1;
  // The sun or moon crosses the sky with the hour.
  const hour = now.getHours() + now.getMinutes() / 60, span = night ? ((hour + 5) % 24) / 10 : (hour - 5) / 14;
  const ox = w * (.1 + .8 * span), oy = h * (.42 - Math.sin(span * Math.PI) * .28);
  const glow = c.createRadialGradient(ox, oy, 0, ox, oy, 130 * s); glow.addColorStop(0, night ? "rgba(255,248,216,.4)" : "rgba(255,240,190,.9)"); glow.addColorStop(1, "rgba(255,240,190,0)");
  c.fillStyle = glow; c.fillRect(0, 0, w, h); disc(c, ox, oy, 36 * s, night ? "#f4ecc6" : "#fff2c0");
  for (let i = 0; i < 3; i++) {
    const x = ((rnd(i, 7) * 1.4 + t * (.006 + i * .002)) % 1.4 - .2) * w, y = h * (.14 + i * .1);
    c.globalAlpha = night ? .16 : .55; c.fillStyle = night ? th.soft : "#ffffff"; c.beginPath(); for (const [dx, r] of [[-46, 24], [0, 36], [44, 26]]) { c.moveTo(x + (dx + r) * s, y); c.arc(x + dx * s, y, r * s, 0, TAU); } c.roundRect(x - 62 * s, y, 126 * s, 25 * s, 12 * s); c.fill();
  }
  c.globalAlpha = 1;
  // Layered hills with pines, then windmills whose sails turn.
  for (let k = 0; k < 3; k++) {
    c.globalAlpha = night ? .5 + k * .2 : .28 + k * .24; c.fillStyle = night ? ["#223247", "#16222f", "#0b131c"][k] : th.soft; c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x < w * 1.05; x += w / 60) c.lineTo(x, h * (.66 + k * .1) - Math.sin(x / w * (5 + k * 2) + k * 2) * h * .05 - Math.sin(x / w * 17 + k) * h * .012);
    c.lineTo(w, h); c.fill();
  }
  c.globalAlpha = 1;
  for (const [x, y, r] of [[.12, .72, 1], [.9, .76, .75]]) {
    const px = x * w, py = y * h, q = 62 * s * r; c.fillStyle = th.ink; c.globalAlpha = .75;
    c.beginPath(); c.moveTo(px - 8 * s * r, py + q * 1.7); c.lineTo(px - 4 * s * r, py); c.lineTo(px + 4 * s * r, py); c.lineTo(px + 8 * s * r, py + q * 1.7); c.fill();
    c.lineWidth = 6 * s * r; c.strokeStyle = th.ink;
    for (let i = 0; i < 4; i++) { const a = t * .6 * r + i * Math.PI / 2; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(a) * q, py + Math.sin(a) * q); c.stroke(); }
    disc(c, px, py, 7 * s * r, th.accent); c.globalAlpha = 1;
  }
  // The slow drift that protects an always-on screen.
  const dx = Math.sin(t * .05) * 10 * s, dy = Math.cos(t * .037) * 7 * s, x = w / 2 + dx, y = h * .4 + dy;
  c.shadowColor = night ? "rgba(0,0,0,.7)" : "rgba(255,255,255,.75)"; c.shadowBlur = 14 * s;
  text(c, greeting(now.getHours()), x, y - 96 * s, 30 * s, th.soft, 600);
  text(c, `${clockText(now)}:${pad(now.getSeconds())} ${now.getHours() >= 12 ? "PM" : "AM"}`, x, y, 122 * s, th.ink, 800);
  text(c, now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }).toUpperCase(), x, y + 88 * s, 32 * s, th.soft, 700);
  text(c, MESSAGES[now.getDate() % MESSAGES.length], x, y + 128 * s, 23 * s, th.soft, 500);
  c.shadowBlur = 0;
  round(c, w - 262 * s, h - 54 * s, 244 * s, 36 * s, 18 * s, "rgba(10,20,30,.55)"); text(c, th.name, w - 140 * s, h - 36 * s, 17 * s, "#ffffff", 600);
}

/* ------------------------------- SnowDesk ------------------------------- */
/** Features named in SnowDesk's own README, shown one after another. */
export const SNOW_SCENES = ["Snow piles up on your windows", "Rain and storms", "Autumn leaves", "Fireflies at night", "Christmas lights"] as const;
const SCENE_TIME = 9;
const WINDOWS = [{ x: .1, y: .3, w: .4, h: .44, title: "portfolio.tsx" }, { x: .56, y: .2, w: .34, h: .36, title: "Notes" }] as const;

function snowman(c: Ctx, x: number, y: number, r: number) {
  disc(c, x, y - r, r, "#f7fbff"); disc(c, x, y - r * 2.45, r * .7, "#ffffff"); disc(c, x, y - r * 3.45, r * .5, "#ffffff");
  round(c, x - r * .5, y - r * 4.15, r, r * .16, 2, "#25303b"); round(c, x - r * .33, y - r * 4.75, r * .66, r * .65, 2, "#25303b");
  for (const k of [-1, 1]) disc(c, x + k * r * .17, y - r * 3.55, r * .06, "#1c242c");
  c.fillStyle = "#ee8a3a"; c.beginPath(); c.moveTo(x, y - r * 3.48); c.lineTo(x + r * .5, y - r * 3.36); c.lineTo(x, y - r * 3.3); c.fill();
  c.strokeStyle = "#c8323c"; c.lineWidth = r * .2; c.beginPath(); c.moveTo(x - r * .42, y - r * 3.02); c.quadraticCurveTo(x, y - r * 2.8, x + r * .42, y - r * 3.02); c.stroke();
}
function snowDesk(c: Ctx, w: number, h: number, t: number, now: Date) {
  const s = h / 576, scene = Math.floor(t / SCENE_TIME) % SNOW_SCENES.length, at = t % SCENE_TIME, bar = 30 * s;
  const dark = scene === 3 || scene === 4, winter = scene === 0 || scene === 4;
  const sky = c.createLinearGradient(0, 0, 0, h), [a, b] = [["#6f9cc8", "#dcebf7"], ["#46576a", "#8a9cab"], ["#e39a55", "#f7dfb4"], ["#0d1a30", "#2c4560"], ["#12203c", "#46597c"]][scene];
  sky.addColorStop(0, a); sky.addColorStop(1, b); c.fillStyle = sky; c.fillRect(0, 0, w, h);
  for (let k = 0; k < 2; k++) {
    c.fillStyle = winter ? ["#a9c3dc", "#eef5fb"][k] : scene === 2 ? ["#b5713a", "#8a5a2c"][k] : scene === 1 ? ["#4d6259", "#3a4d45"][k] : ["#1b3140", "#122430"][k];
    c.beginPath(); c.moveTo(0, h); for (let x = 0; x < w * 1.05; x += w / 40) c.lineTo(x, h * (.68 + k * .16) - Math.sin(x / w * (6 - k * 2) + 1 + k * 3) * h * .06); c.lineTo(w, h); c.fill();
  }
  const pile = scene === 0 ? Math.min(1, at / 7) : scene === 4 ? .8 : 0;
  // Two ordinary windows; the weather lands on them and clicks would pass straight through.
  for (const win of WINDOWS) {
    const x = win.x * w, y = win.y * h, ww = win.w * w, wh = win.h * h;
    c.shadowColor = "rgba(0,0,0,.35)"; c.shadowBlur = 22 * s; round(c, x, y, ww, wh, 11 * s, dark ? "#1e2631" : "#fbfcfd"); c.shadowBlur = 0;
    round(c, x, y, ww, 30 * s, 11 * s, dark ? "#2b3542" : "#e6eaee");
    ["#ff5f57", "#febc2e", "#28c840"].forEach((col, i) => disc(c, x + (18 + i * 18) * s, y + 15 * s, 5.5 * s, col));
    text(c, win.title, x + ww / 2, y + 16 * s, 14 * s, dark ? "#c8d2dc" : "#56626e", 600);
    for (let i = 0; i < Math.floor((wh / s - 50) / 20); i++) round(c, x + (18 + (i % 3) * 14) * s, y + (46 + i * 20) * s, ww * (.25 + rnd(i, win.w * 10) * .45), 8 * s, 4 * s, dark ? ["#5b8fd0", "#8a9bb0", "#6fb58c"][i % 3] : ["#7aa5dc", "#c3ccd6", "#8ecba6"][i % 3]);
    if (pile) {
      c.fillStyle = "#ffffff"; c.beginPath(); c.moveTo(x - 4 * s, y + 4 * s);
      for (let i = 0; i <= 24; i++) { const u = i / 24; c.lineTo(x - 4 * s + (ww + 8 * s) * u, y - (Math.sin(u * Math.PI) ** .4 * 15 + Math.sin(u * 19 + win.x * 40) * 3) * s * pile); }
      c.lineTo(x + ww + 4 * s, y + 4 * s); c.fill();
    }
  }
  const ground = h - 10 * s - pile * 16 * s;
  if (winter) {
    c.fillStyle = "#ffffff"; c.beginPath(); c.moveTo(0, h); for (let x = 0; x < w * 1.05; x += w / 40) c.lineTo(x, ground - Math.sin(x / w * 11) * 5 * s); c.lineTo(w, h); c.fill();
    snowman(c, w * .8, ground + 4 * s, 26 * s);
  }
  // Weather.
  const n = scene === 1 ? 130 : scene === 3 ? 34 : scene === 2 ? 46 : 110;
  for (let i = 0; i < n; i++) {
    const speed = .5 + rnd(i, 4), px = rnd(i) * 1.1 - .05, r = rnd(i, 3);
    if (scene === 1) { const y = ((rnd(i, 2) + t * speed * 1.1) % 1) * h, x = (px + y / h * .06) * w; c.strokeStyle = "rgba(215,230,245,.55)"; c.lineWidth = 1.6 * s; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 3 * s, y - 20 * s); c.stroke(); continue; }
    if (scene === 3) { const x = (px + Math.sin(t * .4 * speed + i) * .05) * w, y = (.35 + rnd(i, 2) * .6 + Math.cos(t * .5 * speed + i) * .04) * h; c.globalAlpha = .25 + .75 * Math.max(0, Math.sin(t * 1.8 + i * 2)); disc(c, x, y, 7 * s, "rgba(245,226,110,.28)"); disc(c, x, y, 2.6 * s, "#fff3a0"); c.globalAlpha = 1; continue; }
    let y = ((rnd(i, 2) + t * speed * (scene === 2 ? .09 : .13)) % 1) * h; const x = (px + Math.sin(t * speed + i) * .015) * w;
    if (scene === 2) { c.save(); c.translate(x + Math.sin(t + i) * 22 * s, y); c.rotate(t * speed + i); c.fillStyle = ["#c8501e", "#e3a02c", "#9c3a1a"][i % 3]; c.beginPath(); c.ellipse(0, 0, 9 * s, 4.5 * s, 0, 0, TAU); c.fill(); c.restore(); continue; }
    // Flakes stop on whatever they meet.
    for (const win of WINDOWS) if (x > win.x * w && x < (win.x + win.w) * w && y > win.y * h && r > .45) y = -20;
    disc(c, x, Math.min(y, ground), (1.4 + r * 2.8) * s, "rgba(255,255,255,.92)");
  }
  if (scene === 4) {
    c.strokeStyle = "#20362c"; c.lineWidth = 3 * s; const bulbs = 26, sag = (i: number) => bar + (14 + Math.sin((i % 6.5) / 6.5 * Math.PI) * 24) * s;
    c.beginPath(); for (let i = 0; i <= bulbs; i += .25) c.lineTo(i / bulbs * w, sag(i)); c.stroke();
    for (let i = 0; i <= bulbs; i++) { const on = (i + Math.floor(t * 2.5)) % 3 !== 0, col = ["#ff4f4f", "#ffd24a", "#56d57a", "#5aa9ff"][i % 4], x = i / bulbs * w, y = sag(i) + 10 * s; c.globalAlpha = on ? 1 : .35; if (on) disc(c, x, y, 13 * s, `${col}44`); disc(c, x, y, 6 * s, col); c.globalAlpha = 1; }
  }
  // Menu bar, where the app lives, with the real time.
  c.fillStyle = dark ? "rgba(16,24,36,.8)" : "rgba(255,255,255,.78)"; c.fillRect(0, 0, w, bar); const ink = dark ? "#e8eef5" : "#1d2731";
  text(c, "Finder    File    Edit    View", 20 * s, bar / 2 + 1, 14.5 * s, ink, 600, "left");
  text(c, `❄  ${now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}  ${now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`, w - 18 * s, bar / 2 + 1, 14.5 * s, ink, 600, "right");
  const label = SNOW_SCENES[scene]; c.font = `600 ${20 * s}px ${FONT}`; const lw = c.measureText(label).width + 40 * s;
  round(c, w / 2 - lw / 2, h - 62 * s, lw, 38 * s, 19 * s, "rgba(12,22,34,.78)"); text(c, label, w / 2, h - 42 * s, 20 * s, "#ffffff", 600);
}

/* ------------------------------- OpenFlow ------------------------------- */
const PHRASES = [
  ["um so can we uh move the meeting to friday", "Can we move the meeting to Friday?"],
  ["thanks for the the update i will check it like tonight", "Thanks for the update. I will check it tonight."],
] as const;
function openFlow(c: Ctx, w: number, h: number, t: number) {
  const s = h / 576, loop = 10, phrase = PHRASES[Math.floor(t / loop) % PHRASES.length], at = t % loop, talking = at < 4.6;
  const bg = c.createLinearGradient(0, 0, w, h); bg.addColorStop(0, "#141a2c"); bg.addColorStop(1, "#33284c"); c.fillStyle = bg; c.fillRect(0, 0, w, h);
  text(c, "OpenFlow", w / 2, 66 * s, 38 * s, "#ffffff", 750); text(c, "Hold a key, speak, and polished text appears at the cursor", w / 2, 108 * s, 20 * s, "#b9bfd8", 500);
  const x = w * .14, y = h * .29, ww = w * .72, wh = h * .3;
  c.shadowColor = "rgba(0,0,0,.4)"; c.shadowBlur = 26 * s; round(c, x, y, ww, wh, 14 * s, "#fbfcff"); c.shadowBlur = 0; round(c, x, y, ww, 34 * s, 14 * s, "#e8ebf3");
  ["#ff5f57", "#febc2e", "#28c840"].forEach((col, i) => disc(c, x + (20 + i * 19) * s, y + 17 * s, 6 * s, col)); text(c, "New message", x + ww / 2, y + 18 * s, 15 * s, "#5b6478", 600);
  const done = at > 5.6 ? phrase[1].slice(0, Math.floor((at - 5.6) * 34)) : "";
  text(c, done, x + 30 * s, y + 88 * s, 31 * s, "#1b2233", 600, "left"); c.font = `600 ${31 * s}px ${FONT}`;
  if (Math.floor(t * 2) % 2) round(c, x + 32 * s + c.measureText(done).width, y + 70 * s, 3 * s, 36 * s, 1, "#5b6bff");
  // The recording pill, with the raw words above it.
  text(c, talking ? phrase[0].slice(0, Math.floor(at * 12)) : phrase[0], w / 2, h * .71, 23 * s, talking ? "#ffd9a0" : "rgba(255,217,160,.45)", 500);
  round(c, w / 2 - 150 * s, h * .78, 300 * s, 62 * s, 31 * s, "#05070d");
  for (let i = 0; i < 27; i++) { const a = talking ? Math.abs(Math.sin(t * 7 + i * .9) * Math.sin(t * 3.1 + i * .37)) : .06; round(c, w / 2 + (i - 13) * 9 * s - 2.5 * s, h * .78 + 31 * s - (4 + a * 21) * s, 5 * s, (8 + a * 42) * s, 2.5 * s, talking ? "#8f9bff" : "#59607c"); }
  text(c, talking ? "Listening" : at < 5.6 ? "Removing filler words" : "Typed at the cursor", w / 2, h * .94, 19 * s, "#b9bfd8", 600);
}

/** Draw one frame. `t` is seconds since the demo started and `now` the visitor's own clock. */
export function drawLive(demo: LiveDemo, c: Ctx, w: number, h: number, t: number, now = new Date()) {
  c.save();
  if (demo === "mood-clock") moodClock(c, w, h, t, now); else if (demo === "snowdesk") snowDesk(c, w, h, t, now); else openFlow(c, w, h, t);
  c.restore();
}
