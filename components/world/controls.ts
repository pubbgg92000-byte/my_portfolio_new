// Every control, in one list. The hint at the bottom of the screen and the settings panel both read it. No React, so tests can check it.

export type MoveKind = "walk" | "fly" | "drive" | "ride" | "boat";
export type Control = [keys: string, does: string];

export const CONTROLS: { id: MoveKind | "always" | "touch" | "auto"; title: string; rows: Control[] }[] = [
  { id: "auto", title: "Auto-move on foot or in flight", rows: [["Double-click", "Start moving forward, then move the mouse to steer"], ["W twice / ↑ twice", "Start without holding a key"], ["Click or Esc", "Stop auto-move. Movement keys take over."]] },
  { id: "walk", title: "On foot", rows: [["W A S D", "Walk"], ["Shift", "Run"], ["Space", "Jump outdoors, also over low walls and planters"], ["F", "Take off"], ["E", "Open, enter the car or the boat"], ["1 – 6", "Wave, clap, sit and more"]] },
  { id: "fly", title: "Flying", rows: [["W A S D", "Fly"], ["Space", "Up"], ["Shift", "Down"], ["Wheel", "Go to the cursor, or back"], ["F", "Land"]] },
  { id: "drive", title: "In the car", rows: [["W S", "Gas and brake"], ["A D", "Steer"], ["Space", "Drift"], ["Z X", "Indicators"], ["H", "Horn"], ["E", "Get out"]] },
  { id: "boat", title: "In the motorboat", rows: [["W S", "Throttle and reverse"], ["A D", "Steer"], ["E", "Get out when slow"]] },
  { id: "always", title: "Anywhere", rows: [["Drag", "Look around"], ["Wheel", "Zoom to the cursor"], ["V", "First or third person"], ["C", "Call the car"], ["G", "Call ARIA or walk alone"], ["M", "Map"], ["N", "Sound"], ["P", "Photo"], ["K", "Settings"], ["Esc", "Close"]] },
];

export const TOUCH: Control[] = [["Double-tap", "Auto-move on foot or in flight. Drag to steer, tap to stop."], ["Joystick", "Walk or fly"], ["Drag", "Look around"], ["Tap the ground", "Walk there"], ["Plus button", "Car, actions, photo"], ["Pads and pedals", "Steer, gas, brake, drift"]];

/** The few keys worth a line on the screen; the panel has the rest. */
export const HINTS: Record<MoveKind, string> = {
  walk: "WASD: walk · drag: look · F: fly · E: open or drive",
  fly: "WASD: fly · Space / Shift: up / down · drag: look · F: land",
  drive: "W/S: gas and brake · A/D: steer · E: get out",
  ride: "The car is driving · W/A/S/D: take the wheel",
  boat: "W/S: throttle and reverse · A/D: steer · E: get out",
};
