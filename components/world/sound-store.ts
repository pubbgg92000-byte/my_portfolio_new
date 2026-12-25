// The sound switch and volume, kept on this device. Plain TypeScript so tests/sound.spec.ts can load it without a browser.
export const SOUND_KEY = "world-sound";
export type SoundSetting = { on: boolean; volume: number };
export const DEFAULT_VOLUME = .7;
export const clampVolume = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : DEFAULT_VOLUME;

/** Reads what was saved: the current JSON, the older plain "on" / "off", or anything else (which gives the defaults). */
export function parseSetting(raw: string | null): SoundSetting {
  if (raw === "on") return { on: true, volume: DEFAULT_VOLUME };
  if (!raw) return { on: false, volume: DEFAULT_VOLUME };
  try {
    const value: unknown = JSON.parse(raw);
    if (value && typeof value === "object") {
      const { on, volume } = value as Record<string, unknown>;
      return { on: on === true, volume: clampVolume(volume) };
    }
  } catch { /* not JSON: fall through */ }
  return { on: false, volume: DEFAULT_VOLUME };
}

type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void };
/** A tiny store for `useSyncExternalStore`. `storage` is passed in so a test can hand it a fake, or a broken one. */
export function createSoundStore(storage: () => Storage | null) {
  let setting: SoundSetting = { on: false, volume: DEFAULT_VOLUME };
  const listeners = new Set<() => void>();
  const save = () => { try { storage()?.setItem(SOUND_KEY, JSON.stringify(setting)); } catch { /* storage may be blocked */ } };
  const emit = () => listeners.forEach((listener) => listener());
  return {
    get: () => setting,
    /** Picks up the saved choice; returns it. */
    load() {
      let raw: string | null = null;
      try { raw = storage()?.getItem(SOUND_KEY) ?? null; } catch { /* storage may be blocked */ }
      setting = parseSetting(raw);
      emit();
      return setting;
    },
    setOn(on: boolean) { setting = { ...setting, on }; save(); emit(); },
    setVolume(volume: number) { setting = { ...setting, volume: clampVolume(volume) }; save(); emit(); },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
