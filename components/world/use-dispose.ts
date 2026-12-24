import { useEffect, useRef } from "react";

/**
 * Frees GPU resources when their owner unmounts or `deps` change. React's development mode unmounts and
 * remounts every component once; disposing in between can leave geometry without its buffers, so the
 * clean-up waits a moment and is cancelled when the same resources come straight back.
 */
export function useDispose(dispose: () => void, deps: unknown[]) {
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; deps: unknown[] } | null>(null);
  useEffect(() => {
    const last = pending.current;
    if (last && last.deps.every((d, i) => d === deps[i])) clearTimeout(last.timer);
    pending.current = null;
    return () => { pending.current = { timer: setTimeout(dispose, 60), deps }; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
