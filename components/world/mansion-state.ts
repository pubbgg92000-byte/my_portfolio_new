/** Where the visitor is, for other systems (e.g. hide the outdoor city when no window or door looks out). */
export const mansionState = { inside: false, room: "", outdoorsVisible: true };
/** Rooms drawn at the moment; people in any other room stay hidden. */
export const roomsDrawn = { ids: new Set<string>() as ReadonlySet<string> };
export const MANSION_STATE_EVENT = "mansion-state";
export function setMansionState(inside: boolean, room: string, open: boolean) {
  const outdoorsVisible = !inside || open || room === "vestibule" || room === "terrace";
  if (mansionState.inside === inside && mansionState.room === room && mansionState.outdoorsVisible === outdoorsVisible) return;
  mansionState.inside = inside; mansionState.room = room; mansionState.outdoorsVisible = outdoorsVisible;
  if (typeof window !== "undefined") window.dispatchEvent(new Event(MANSION_STATE_EVENT));
}
