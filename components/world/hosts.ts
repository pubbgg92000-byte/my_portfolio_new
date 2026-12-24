import type { PersonId } from "./people-assets";
import { floorY } from "./mansion-rooms";

export type Host = { id: string; person: PersonId; x: number; y: number; z: number; yaw: number; line: string };
const G = floorY(0), F = floorY(1);

/** Where hosts stand and what they say. Keep them off the routes between doors; tests/mission.spec.ts checks the spots. */
export const HOSTS: Host[] = [
  { id: "lobby", person: "elena", x: 5.4, y: G, z: -13.6, yaw: 0, line: "Welcome! Galleries are left and right, stairs straight ahead." },
  { id: "gallery-w", person: "omar", x: -13.6, y: G, z: -20.4, yaw: -Math.PI / 2, line: "Pick any frame to read the full case study." },
  { id: "gallery-e", person: "maya", x: 13.6, y: G, z: -27.6, yaw: Math.PI / 2, line: "Full-stack builds here. Several have live demos." },
  { id: "theatre", person: "victor", x: 44.6, y: G, z: -21.4, yaw: -Math.PI / 2, line: "Take any free seat: press 6 beside it. The screen shows recent projects." },
  { id: "ai-tools", person: "elena", x: 22.2, y: F, z: -43.6, yaw: Math.PI, line: "These are Arvind’s AI tools. Open one to see how it works." },
  { id: "pier", person: "maya", x: 2.4, y: 0.4, z: 289, yaw: Math.PI, line: "Tap the booth for email, résumé and links." },
];
