/**
 * What the stickman says and remembers. They carry one letter from the door to Contact, where the visitor writes it.
 * Every line is short and true: facts come from `content/`, and everything in braces is read from the page at that moment.
 */
export const LINES = {
  arrive: "Thanks for the ride.", quest: "One letter in my bag. It goes to the end of this page.", hello: "Hello. I live on these pages.", late: "It is late. I will be quiet.",
  choose: "Point at a name. The picture changes.", chooseTouch: "Tap a picture to read more.", study: "The full story is behind this link.",
  lab: "Experiments, away from client work.", play: "Press play. The picture moves.", watching: "Shh. It has started.",
  about: "That is Arvind. I am the simple version.", repo: "Last push: {name}.",
  letter: "Here is my letter. It is empty, because you write it.", ways: "Write a message, or copy the address.", delivered: "Letter delivered. Now I have time.",
  copied: "Copied. Paste it into your mail.", form: "You write, I hold the envelope.", missing: "{name} needs another look.", sent: "It is on its way.",
  found: "{n} projects match.", one: "Found it: {title}.", none: "Nothing by that name.", all: "All {n} are back.",
  head: "Status: {status}.", choices: "Worth a look: {title}.", limits: "The limits are written down too.", bigger: "Pictures get bigger when you press them.", next: "Next one: {title}.", again: "You read about {title}. Want another?",
  resume: "The PDF has the full version.", journey: "From 2017 to now, step by step.", shop: "A shop counter came before the code.", courses: "{n} subjects. I counted.", now: "In work right now: {title}.", skills: "Every skill here has work to look at.",
  floor: "My floor is gone!", walls: "Who moved the walls?", back: "Welcome back.", awake: "I was only resting my eyes.",
  push1: "Hey! I was standing there.", push2: "Again? I can climb, you know.", boots: "Boots. Always wear boots.", bull: "Bullseye. Third try.", howdy: "Howdy.", trip: "Who put a pixel there?", wild: "That was fast.", chai: "Chai break.", width: "{n} pixels. I measured.", fixed: "There. Straight again.", fine: "Looks fine.", heavy: "Too heavy.", smile: "Smile, please.", check: "Checking the details.", tidy: "Tidy as I go.", dark: "Dark here. I brought a light.",
} as const;

/** One remark per project, next to its picture. */
export const ABOUT: Record<string, string> = {
  "meals-sdk-monorepo": "One codebase, several meal brands.", "apex-admin-panels": "For people who compare rows all day.", "apex-design-system": "Buttons, forms, cards. Built once, used again.", "mivi-official-website": "Campaign pages with short deadlines.",
  staffly: "Two portals: admins and employees.", nexadesk: "Orders, tasks, staff and bills in one app.", "pro-shoot": "A concept. The studio's text is sample text.", studioflow: "The customer sees it only after a yes.",
  "interview-coach": "Careful. It reads your résumé and asks back.", snowdesk: "It snows on the Mac desktop. Brr.", openflow: "Hold a key, speak, and it types.", "mood-clock": "It drifts slowly, to protect the screen.",
  "sculpt-verse": "Yes, that giraffe is a sculpture.", "forest-life": "A floating island. I would not jump.", "3d-animal-world": "These animals get hungry on their own.",
};

export type Line = keyof typeof LINES;
export const fill = (line: Line, words: Record<string, string | number> = {}) => LINES[line].replace(/\{(\w+)\}/g, (_, key) => String(words[key] ?? ""));

const KEY = "stickman-story";
type Memory = { told: string[]; read: string[]; last: string; delivered: boolean };
/** Lasts as long as the tab: a line is said once, and the letter stays delivered. */
export const memory: Memory = { told: [], read: [], last: "", delivered: false };
const names = (list: unknown) => Array.isArray(list) ? list.filter((name) => typeof name === "string") : [];
try { const old = JSON.parse(sessionStorage.getItem(KEY) ?? "{}"); Object.assign(memory, { told: names(old.told), read: names(old.read), last: typeof old.last === "string" ? old.last : "", delivered: old.delivered === true }); } catch { /* Starts fresh. */ }
export const remember = () => { try { sessionStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* Lasts until the page is closed. */ } };
