import { TALL } from "./body";

/** What the stickman knows about the page: which edges carry him, and where he would stand in front of words. All in page pixels. */
export type Kind = "floor" | "picture" | "button" | "sign" | "heading" | "stage";
export type Surface = { el: Element; kind: Kind; y: number; x0: number; x1: number; /** Parts of the edge where nothing to read or press is behind him. */ free: [number, number][] };
export type Box = { el: Element; l: number; t: number; r: number; b: number };

const EDGES: readonly [selector: string, kind: Kind, edge: "top" | "bottom"][] = [
  [".block-head", "floor", "bottom"], [".lab, .contact, .site-footer", "floor", "top"], [".timeline > li, .study-body > section, .facts > div, .resume-skills li, .courses, .study-next", "floor", "top"],
  [".row-picture, .clip, .about > img, .inner-view, .study-cover img, .study-pictures img", "picture", "top"],
  [".button, .project-row[data-on] .row-name", "button", "top"], [".index-group h3", "sign", "top"], ["h1, h2, .contact-name", "heading", "top"],
];
const CONTROLS = "button, input, textarea, .button";
const visible = (el: Element) => typeof el.checkVisibility !== "function" || el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
const lines = (el: Node) => { const range = document.createRange(); range.selectNodeContents(el); return [...range.getClientRects()].filter(({ width, height }) => width > 3 && height > 3); };

/** On very large letters the air between them shows. There he stands only on these points: how far along the letter its top is. */
const TOPS: Record<string, number> = { A: .5, M: .16, N: .16, b: .16, d: .86, h: .16, i: .5, k: .16, l: .5, t: .5 };
function tops(el: Element): number[] | null {
  if (parseFloat(getComputedStyle(el).fontSize) < 100) return null;
  const found: number[] = [], walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) [...node.nodeValue!].forEach((letter, i) => { if (!(letter in TOPS)) return; range.setStart(node, i); range.setEnd(node, i + 1); const box = range.getBoundingClientRect(); found.push(box.left + scrollX + box.width * TOPS[letter]); });
  return found;
}

/** Top edge of a surface now: cheap enough for every frame. Headings carry him on their capitals. */
export function edgeOf(el: Element, kind: Kind): { y: number; x0: number; x1: number } | null {
  if (!el.isConnected) return null;
  const box = kind === "heading" ? lines(el)[0] : el.getBoundingClientRect();
  if (!box || box.width < 8) return null;
  const y = kind === "heading" ? box.top + parseFloat(getComputedStyle(el).fontSize) * ((el as Element & { currentCSSZoom?: number }).currentCSSZoom ?? 1) * .19 : kind === "stage" || el.matches(".block-head") ? box.bottom : box.top;
  return { y: y + scrollY, x0: box.left + scrollX, x1: box.right + scrollX };
}

/** Reads the page again. Called after it changed, not while he moves. `staged` adds the place in front of the chosen project's picture. */
export function survey(size: number, top: number, staged = false): { surfaces: Surface[]; words: Box[] } {
  const root = document.querySelector(".site")!, words: Box[] = [], off = { x: scrollX, y: scrollY }, half = 15 * size, tall = (TALL + 6) * size;
  const mine = (el: Element) => !el.closest(".drive, .site-header") && visible(el);
  // Every piece of text, whatever element holds it.
  const shown = new Map<Element, boolean>(), walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement!; if (!node.nodeValue!.trim()) continue;
    if (!shown.has(el)) shown.set(el, !el.closest(".sr-only, .buddy, script, style") && mine(el));
    if (shown.get(el)) for (const { left, top, right, bottom } of lines(node)) words.push({ el, l: left + off.x, t: top + off.y, r: right + off.x, b: bottom + off.y });
  }
  for (const el of root.querySelectorAll(CONTROLS)) if (mine(el)) { const { left, top, right, bottom } = el.getBoundingClientRect(); words.push({ el, l: left + off.x, t: top + off.y, r: right + off.x, b: bottom + off.y }); }
  const found: Surface[] = [], wide = document.documentElement.clientWidth;
  const read = (el: Element, kind: Kind) => {
    if (!mine(el) || el.closest("nav")) return;
    const edge = edgeOf(el, kind);
    if (!edge || edge.x1 - edge.x0 < 40 * size) return;
    const near = words.filter(({ el: word, t, b }) => !(kind === "heading" && el.contains(word)) && b > edge.y - tall && t < edge.y - 3), free: [number, number][] = [], from = Math.max(edge.x0 + 7, half + 4), to = Math.min(edge.x1 - 7, wide - half - 4);
    const peaks = kind === "heading" ? tops(el) : null;
    let start = NaN;
    for (let x = from; x <= to + .1; x += 4) {
      const open = (!peaks || peaks.some((peak) => Math.abs(peak - x) < 9)) && !near.some(({ l, r }) => r > x - half && l < x + half);
      if (open && Number.isNaN(start)) start = x;
      if ((!open || x + 4 > to) && !Number.isNaN(start)) { const end = open ? x : x - 4; if (end - start >= 10) free.push([start, end]); start = NaN; }
    }
    if (free.length) found.push({ el, kind, ...edge, free });
  };
  for (const [selector, kind] of EDGES) for (const el of root.querySelectorAll(selector)) read(el, kind);
  // Nothing on screen carries them: in front of the project's picture then, like a speaker in front of a slide.
  if (!found.some(({ y }) => y - off.y - TALL * size > top && y - off.y < innerHeight - 6)) staged = true;
  if (staged) for (const el of root.querySelectorAll(".project-row[data-on] .row-picture")) read(el, "stage");
  return { surfaces: found, words };
}

export type Spot = { surface: Surface; x: number; span: [number, number] };
export type Hop = { how: "jump" | "rope" | "ladder"; from: number; to: Spot };
/** How he gets from one edge to another in a single move, or null. Sizes follow what the body can do. */
export function hop(a: Spot, b: Surface, size: number): Hop | null {
  let best: Hop | null = null, cost = Infinity;
  for (const span of b.free) {
    // The two nearest points of both free parts.
    const to = Math.min(span[1], Math.max(span[0], a.x)), from = Math.min(a.span[1], Math.max(a.span[0], to)), across = Math.abs(to - from), rise = a.surface.y - b.y;
    const jump = across < 190 * size && rise < 105 * size && rise > -260 * size && across + Math.max(0, rise) * 1.3 < 230 * size;
    const climb = across < 26 && Math.abs(rise) < 300 && rise > 60 * size;
    const price = Math.abs(from - a.x) + across * 1.5 + Math.abs(rise);
    if ((jump || climb) && price < cost) { cost = price; best = { how: jump ? "jump" : rise > 190 ? "rope" : "ladder", from, to: { surface: b, x: to, span } }; }
  }
  return best;
}

/** Every surface he can reach in at most four moves, each with its shortest chain: one breadth-first search over what is on screen. */
export function routes(from: Spot, all: readonly Surface[], size: number): Map<Surface, Hop[]> {
  const found = new Map<Surface, Hop[]>([[from.surface, []]]), queue: Spot[] = [from];
  for (const at of queue) {
    const path = found.get(at.surface)!;
    if (path.length > 3) continue;
    for (const next of all) {
      if (found.has(next)) continue;
      const move = hop(at, next, size);
      if (move) { found.set(next, [...path, move]); queue.push(move.to); }
    }
  }
  return found;
}
