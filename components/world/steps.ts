/**
 * Feet landing. The people's animation says when (people-human.tsx) and the sounds listen (sound.tsx and its helpers).
 * Only people near the camera report their steps, and nobody does while no one listens.
 */
export type Step = {
  /** Where the foot lands (m). */ x: number; y: number; z: number;
  left: boolean;
  /** How fast the person is going (m/s): a walk is about 1.4, a run 4 or more. */ speed: number;
  /** The visitor's own feet, which are only drawn in third person. */ own: boolean;
};
const heard = new Set<(step: Step) => void>();
/** Listen for steps; the result stops listening. */
export function onStep(listener: (step: Step) => void) { heard.add(listener); return () => { heard.delete(listener); }; }
export const stepsHeard = () => heard.size > 0;
export function stepLanded(step: Step) { for (const listener of heard) listener(step); }
