/** What the mouse ring shows (cursor.tsx), kept apart from the page so that it can be tested. */

/** Keys held to walk, drive or fly. */
const MOVING = /^(Key[WASDQE]|Arrow(Up|Down|Left|Right)|Space|Shift(Left|Right))$/;
/** A full ring over the 3D view, only the dot over the page's own controls, so it never covers the words on a button. */
export const ringOver = (target: { tagName?: string } | null) => (target?.tagName === "CANVAS" ? "view" : "control");
/** The ring beats while the keyboard is in use and the mouse has been still this long (ms): that is when the pointer gets lost. */
export const STILL = 900;
export const lost = (key: string, sinceMoved: number) => MOVING.test(key) && sinceMoved > STILL;
