// What the visitor's character wears, kept on this device. Plain TypeScript, so tests/wardrobe.spec.ts can load it without a browser.
// hero-dress.ts paints it on the character, wardrobe-panel.tsx is where it is chosen, WARDROBE is where the piece of furniture stands.
import { floorY } from "./mansion-rooms";

export const PIECES = ["jacket", "trousers", "shirt", "tie", "shoes"] as const;
export type Piece = typeof PIECES[number];
export const PATTERNS = ["plain", "pinstripe", "check"] as const;
export type Pattern = typeof PATTERNS[number];
export type Clothes = Record<Piece, string> & { pattern: Pattern };

/** The colours each piece comes in: [name, colour]. */
export const COLOURS: Record<Piece, readonly (readonly [string, string])[]> = {
  jacket: [["Black", "#17181a"], ["Charcoal", "#3b3f44"], ["Navy", "#1c2b4a"], ["Royal blue", "#233f72"], ["Forest green", "#24473a"], ["Burgundy", "#5c1c2b"], ["Plum", "#46294f"], ["Brown", "#5a4030"], ["Sand", "#b39f7f"], ["Ivory", "#dcd5c5"]],
  trousers: [["Black", "#141416"], ["Charcoal", "#36393d"], ["Navy", "#19253f"], ["Denim", "#334b6b"], ["Olive", "#4a4c34"], ["Brown", "#4c382b"], ["Stone", "#8d8270"], ["Sand", "#a89474"], ["Ivory", "#d3cbbb"]],
  shirt: [["White", "#f1efea"], ["Cream", "#eadfc4"], ["Sky blue", "#a9c4de"], ["Pink", "#e3b9bb"], ["Mint", "#b7d3c2"], ["Lilac", "#c5bbdc"], ["Slate", "#5d6a78"], ["Black", "#26272a"]],
  tie: [["Red", "#a3232d"], ["Burgundy", "#5f1a28"], ["Navy", "#1c2c54"], ["Emerald", "#1f6a4d"], ["Gold", "#c29a45"], ["Silver", "#9aa1a8"], ["Coral", "#d9654c"], ["Black", "#17181b"]],
  shoes: [["Black", "#1b1a19"], ["Dark brown", "#3f291c"], ["Tan", "#8a5a34"], ["Oxblood", "#4d1a1e"], ["White", "#dedbd3"]],
};
const wear = (jacket: string, trousers: string, shirt: string, tie: string, shoes: string, pattern: Pattern = "plain"): Clothes => ({ jacket, trousers, shirt, tie, shoes, pattern });
/** Complete outfits. The first is what the character comes in. */
export const LOOKS: readonly { id: string; name: string; clothes: Clothes }[] = [
  { id: "classic", name: "Classic black", clothes: wear("#17181a", "#141416", "#f1efea", "#a3232d", "#1b1a19") },
  { id: "navy", name: "Navy pinstripe", clothes: wear("#1c2b4a", "#19253f", "#f1efea", "#5f1a28", "#3f291c", "pinstripe") },
  { id: "blazer", name: "Blazer and stone", clothes: wear("#233f72", "#8d8270", "#a9c4de", "#1c2c54", "#8a5a34") },
  { id: "tweed", name: "Country check", clothes: wear("#5a4030", "#4c382b", "#eadfc4", "#1f6a4d", "#3f291c", "check") },
  { id: "summer", name: "Summer sand", clothes: wear("#b39f7f", "#a89474", "#f1efea", "#d9654c", "#8a5a34") },
  { id: "evening", name: "Ivory evening", clothes: wear("#dcd5c5", "#141416", "#f1efea", "#17181b", "#1b1a19") },
  { id: "burgundy", name: "Burgundy night", clothes: wear("#5c1c2b", "#141416", "#26272a", "#c29a45", "#1b1a19") },
  { id: "forest", name: "Forest and gold", clothes: wear("#24473a", "#36393d", "#eadfc4", "#c29a45", "#3f291c") },
];
export const same = (a: Clothes, b: Clothes) => a.pattern === b.pattern && PIECES.every((p) => a[p] === b[p]);

export const WARDROBE_KEY = "world-wardrobe";
/** What was saved, or for anything that is not a colour of ours the original. */
export function parseClothes(raw: string | null): Clothes {
  const clothes = { ...LOOKS[0].clothes };
  try {
    const value: unknown = JSON.parse(raw ?? "null");
    if (!value || typeof value !== "object") return clothes;
    const saved = value as Record<string, unknown>;
    for (const p of PIECES) if (COLOURS[p].some(([, c]) => c === saved[p])) clothes[p] = saved[p] as string;
    if (PATTERNS.includes(saved.pattern as Pattern)) clothes.pattern = saved.pattern as Pattern;
  } catch { /* not JSON */ }
  return clothes;
}
type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void };
/** A tiny store for `useSyncExternalStore`. */
export function createWardrobe(storage: () => Storage | null) {
  let clothes = LOOKS[0].clothes;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  return {
    get: () => clothes,
    load() { let raw: string | null = null; try { raw = storage()?.getItem(WARDROBE_KEY) ?? null; } catch { /* storage may be blocked */ } clothes = parseClothes(raw); emit(); },
    put(next: Partial<Clothes>) { clothes = { ...clothes, ...next }; try { storage()?.setItem(WARDROBE_KEY, JSON.stringify(clothes)); } catch { /* storage may be blocked */ } emit(); },
    subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
  };
}
export const wardrobe = createWardrobe(() => (typeof window === "undefined" ? null : window.localStorage));

/** In the Master Bedroom, against its east wall; `view` is where one stands to open it. */
export const WARDROBE = { x: -12.25, z: -11, width: 3, height: 2.9, floor: floorY(2), view: [-14.9, -11] as [number, number], yaw: -Math.PI / 2 } as const;
