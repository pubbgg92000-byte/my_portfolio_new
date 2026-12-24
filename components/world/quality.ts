export type QualityTier = "low" | "medium" | "high";
export type QualityChoice = "auto" | QualityTier;

/** Current quality, read by scenery and traffic. `change` fires on window as QUALITY_EVENT. */
export const worldQuality: { tier: QualityTier } = { tier: "high" };
export const QUALITY_EVENT = "world:quality";
/** A phone: touch first and a narrow screen. Scenery uses it to draw fewer triangles; read it once, on mount. */
export const isPhone = () => typeof window !== "undefined" && matchMedia("(pointer: coarse)").matches && Math.min(window.innerWidth, window.innerHeight) < 600;

const KEY = "world-quality";
const TIERS: QualityTier[] = ["low", "medium", "high"];

/** Highest pixel ratio per tier; phones stay lower because their screens are denser. */
export const dprCap = (tier: QualityTier, coarse: boolean) =>
  tier === "low" ? 1 : tier === "medium" ? 1.25 : coarse ? 1.5 : 1.75;

export const stepDown = (tier: QualityTier): QualityTier => TIERS[Math.max(0, TIERS.indexOf(tier) - 1)];

export function setQuality(tier: QualityTier) {
  if (worldQuality.tier === tier) return;
  worldQuality.tier = tier;
  window.dispatchEvent(new CustomEvent(QUALITY_EVENT, { detail: { tier } }));
}

/** Starting tier from the device; the performance monitor lowers it if frames are slow. */
export function detectTier(): QualityTier {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const cores = navigator.hardwareConcurrency ?? 8;
  if (memory <= 2 || cores <= 2) return "low";
  return matchMedia("(pointer: coarse)").matches || memory <= 4 || cores <= 4 ? "medium" : "high";
}

export function savedQuality(): QualityChoice {
  try {
    const value = localStorage.getItem(KEY) as QualityTier | null;
    return value && TIERS.includes(value) ? value : "auto";
  } catch { return "auto"; }
}
export function saveQuality(choice: QualityChoice) {
  try { if (choice === "auto") localStorage.removeItem(KEY); else localStorage.setItem(KEY, choice); } catch { /* storage may be blocked */ }
}
