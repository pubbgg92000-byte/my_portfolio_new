/** What ARIA is saying: written by the canvas (guide.tsx), shown as a caption (aria-card.tsx) and, when the visitor wants, spoken by the browser. */
import { useSyncExternalStore } from "react";
import type { Topic } from "./aria-talk";
import { visits } from "./visit";

export type Caption = Topic & { go?: string };
let line: Caption | null = null;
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
  s.speak(words);
}
export const ariaVoice = {
  now: () => line,
  say(next: Caption | null) {
    if (next?.id === line?.id && next?.title === line?.title) return;
    line = next;
    if (next && visits.get().speaker) speak(`${next.title.replace(/[.!?]$/, "")}. ${next.text}`);
    listeners.forEach((l) => l());
  },
  /** Stops the voice; the caption stays. */
  quiet: () => synth()?.cancel(),
  speaker(on: boolean) { visits.set({ speaker: on }); if (!on) synth()?.cancel(); else if (line) speak(`${line.title}. ${line.text}`); },
};
export const useCaption = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, ariaVoice.now, () => null);
