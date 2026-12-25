/** What ARIA is saying: written by the canvas (guide.tsx), shown as a caption (aria-card.tsx) and, when the visitor wants, spoken by the browser. */
import { useSyncExternalStore } from "react";
import type { Topic } from "./aria-talk";
import { visits } from "./visit";

export type Caption = Topic & { go?: string };
let line: Caption | null = null;
/** Until when (ms) her mouth moves: while the browser speaks, or for as long as the caption takes to say. */
let mouthUntil = 0;
let spoken: SpeechSynthesisUtterance | null = null;
/** How long a sentence takes to say aloud (ms). */
export const sayTime = (text: string) => Math.min(14000, 500 + text.length * 62);
const listeners = new Set<() => void>();
const synth = () => typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
export const canSpeak = () => !!synth();

function speak(text: string) {
  const s = synth();
  if (!s) return;
  s.cancel();
  const words = new SpeechSynthesisUtterance(text), voice = s.getVoices().filter((v) => v.lang.startsWith("en"));
  words.lang = "en"; words.rate = 1.02; words.volume = .9;
  words.voice = voice.find((v) => /samantha|serena|karen|moira|google uk english female|aria|jenny/i.test(v.name)) ?? voice[0] ?? null;
  // The mouth stops with the voice, whatever the guess was.
  spoken = words;
  // Some browsers never report the end of a long sentence, so there is a limit; and the end of a sentence that was cut off is not the end of this one.
  words.onstart = () => { if (spoken === words) mouthUntil = performance.now() + 2 * sayTime(text) + 2000; };
  words.onend = words.onerror = () => { if (spoken === words) mouthUntil = 0; };
  s.speak(words);
}
export const ariaVoice = {
  now: () => line,
  say(next: Caption | null) {
    if (next?.id === line?.id && next?.title === line?.title) return;
    line = next;
    mouthUntil = next ? performance.now() + sayTime(`${next.title}. ${next.text}`) : 0;
    if (next && visits.get().speaker) speak(`${next.title.replace(/[.!?]$/, "")}. ${next.text}`);
    listeners.forEach((l) => l());
  },
  /** Stops the voice; the caption stays. */
  quiet() { mouthUntil = 0; synth()?.cancel(); },
  speaking: () => performance.now() < mouthUntil,
  speaker(on: boolean) { visits.set({ speaker: on }); if (!on) { mouthUntil = 0; synth()?.cancel(); } else if (line) speak(`${line.title}. ${line.text}`); },
};
export const useCaption = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, ariaVoice.now, () => null);
