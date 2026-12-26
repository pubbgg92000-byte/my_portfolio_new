/** What the island is dressed for, decided by the visitor's own date. Pure, so tests can walk through whole years. */
export type Theme = "christmas" | "newyear" | "sankranti" | "republic" | "holi" | "ugadi" | "independence" | "diwali";
export type ThemeChoice = "auto" | "none" | Theme;

export type Look = {
  label: string;
  /** Snow, ice, the market, the dressed fir and the carollers: Christmas and New Year share them. */
  winter: boolean;
  /** Bulbs on the house and the gate, and on the strings across the avenue. */
  trim: readonly string[]; strings: readonly string[];
  /** Little flags under the strings, and the cloth of the banners. Null leaves both out. */
  flags: readonly string[] | null;
  /** A pattern in coloured powder on the plaza, clay lamps on the planters, kites over the lawns, fireworks after dark. */
  rangoli?: readonly string[]; lamps?: boolean; kites?: boolean; fireworks?: boolean;
  /** Colours drifting through the air. */
  falling?: readonly string[];
};

const WARM = ["#ffd98a", "#ffe7b0"], TRICOLOUR = ["#ff9933", "#ffffff", "#138808"], MARIGOLD = ["#ff9d1e", "#ffc53d", "#ff7a1a"];
export const LOOKS: Record<Theme, Look> = {
  christmas: { label: "Christmas", winter: true, trim: WARM, strings: ["#ff4d4d", "#ffc53d", "#4fd675", "#4da6ff", "#ffe7b0"], flags: null },
  newyear: { label: "New Year", winter: true, trim: ["#ffe7b0", "#f4f7ff"], strings: ["#ffd24a", "#f4f7ff", "#7fb6ff"], flags: ["#d9a92f", "#f3f1ea", "#24477f"], fireworks: true },
  sankranti: { label: "Sankranti", winter: false, trim: WARM, strings: MARIGOLD, flags: ["#e8412f", "#f7b52c", "#1f8f5f", "#2b6fc2"], rangoli: ["#f7b52c", "#e8412f", "#ffffff", "#1f8f5f"], kites: true },
  republic: { label: "Republic Day", winter: false, trim: TRICOLOUR, strings: TRICOLOUR, flags: TRICOLOUR },
  holi: { label: "Holi", winter: false, trim: WARM, strings: ["#ff4fa0", "#ffd23d", "#48d17a", "#4aa8ff", "#a86bff"], flags: ["#e83e8c", "#f7c52c", "#2fae62", "#2f86d9", "#8a4fd3"], rangoli: ["#e83e8c", "#f7c52c", "#2f86d9", "#2fae62"], falling: ["#ff6fb1", "#ffd84a", "#58d88a", "#5cb4ff", "#b27dff"] },
  ugadi: { label: "Ugadi", winter: false, trim: WARM, strings: MARIGOLD, flags: ["#2f8f3e", "#f7b52c", "#4ea64f"], rangoli: ["#ffffff", "#f7b52c", "#2f8f3e", "#d8352a"] },
  independence: { label: "Independence Day", winter: false, trim: TRICOLOUR, strings: TRICOLOUR, flags: TRICOLOUR, kites: true },
  diwali: { label: "Diwali", winter: false, trim: ["#ffbe55", "#ffe0a0"], strings: MARIGOLD, flags: ["#8e2a7c", "#f2a81d", "#c62f3b"], rangoli: ["#e83e8c", "#f2a81d", "#ffffff", "#8e2a7c"], lamps: true, fireworks: true },
};
export const THEMES = Object.keys(LOOKS) as Theme[];

/** Festivals that follow the moon, [month, day] per year. Calendars differ by a day in places, so the decorations stay up for a few. */
export const MOON_DATES: Record<"holi" | "ugadi" | "diwali", Record<number, readonly [number, number]>> = {
  holi: { 2027: [3, 22], 2028: [3, 11], 2029: [3, 1], 2030: [3, 20], 2031: [3, 9] },
  ugadi: { 2027: [4, 7], 2028: [3, 27], 2029: [4, 14], 2030: [4, 3], 2031: [3, 24] },
  diwali: { 2027: [10, 29], 2028: [10, 17], 2029: [11, 5], 2030: [10, 26], 2031: [11, 14] },
};
/** How many days before and after its date a moon festival is up. */
const AROUND = { holi: [2, 2], ugadi: [2, 2], diwali: [4, 3] } as const;

const DAY = 86_400_000;
const dayNumber = (year: number, month: number, day: number) => Date.UTC(year, month - 1, day) / DAY;

/** The festival on a date, or null on an ordinary day, when only the season shows. */
export function themeFor(date: Date): Theme | null {
  const year = date.getFullYear(), month = date.getMonth() + 1, day = date.getDate();
  if (month === 12) return day <= 26 ? "christmas" : "newyear";
  if (month === 1 && day <= 6) return "newyear";
  if (month === 1 && day >= 13 && day <= 16) return "sankranti";
  if (month === 1 && day >= 24 && day <= 27) return "republic";
  if (month === 8 && day >= 13 && day <= 16) return "independence";
  const today = dayNumber(year, month, day);
  for (const theme of ["holi", "ugadi", "diwali"] as const) {
    const on = MOON_DATES[theme][year];
    if (!on) continue;
    const away = today - dayNumber(year, ...on);
    if (away >= -AROUND[theme][0] && away <= AROUND[theme][1]) return theme;
  }
  return null;
}

/** Snow, ice and the market: 1 December to 6 January. */
export const isFestive = (date: Date) => { const theme = themeFor(date); return theme !== null && LOOKS[theme].winter; };

/** The words on the banners. New Year names the year that is coming, or has just come. */
export function greeting(theme: Theme, date: Date): string | null {
  if (theme === "christmas") return null;
  if (theme === "newyear") return `Happy New Year ${date.getFullYear() + (date.getMonth() > 5 ? 1 : 0)}`;
  return `Happy ${LOOKS[theme].label}`;
}

/** Cherry blossom on the spring wind, on days without a festival of their own. */
export const PETALS = ["#ffd3e2", "#ffb9d2", "#fff0f5"] as const;
