"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { Season } from "./climate";
import { envState } from "./env-state";
import { POND } from "./layout";
import { isPhone } from "./quality";
import { ShorePanorama, shoreMirror } from "./shore-panorama";
import { useDispose } from "./use-dispose";

/** Paints the strip that the water mirrors, only near the pond and by the sea, and again after a few steps or when the light changes. */
export function ShoreMirror({ season }: { season: Season }) {
  const strip = useRef<ShorePanorama | null>(null), wait = useRef(0), work = useRef<Generator<void, void> | null>(null), phone = useMemo(isPhone, []);
  useDispose(() => { strip.current?.texture.dispose(); strip.current = null; work.current = null; shoreMirror.uShore.value = null; shoreMirror.uShoreOn.value = 0; }, []);
  useFrame(({ camera }, dt) => {
    const { x, y, z } = camera.position, middle = Math.hypot(x, z), pond = Math.hypot(x - POND.x, z - POND.z), by = pond < 75 && y < 40 || middle > 225 && middle < 520 && y < 60;
    const on = shoreMirror.uShoreOn;
    on.value = Math.max(0, Math.min(1, on.value + (by && shoreMirror.uShore.value ? dt : -dt) * 1.5));
    if (work.current) { if (work.current.next().done) { work.current = null; shoreMirror.uShore.value = strip.current!.texture; } return; }
    if ((wait.current -= dt) > 0 || !by) return;
    const made = strip.current ??= new ShorePanorama(phone), key = `${Math.round(envState.hour * 6)}${envState.weather}${season}`;
    const gone = Math.hypot(x - made.at.x, z - made.at.z, y - made.at.y);
    // By the pond the trees are close, so a few steps change the picture; out at sea it takes a longer way.
    if (key === made.at.key && gone < (pond < 75 ? 2.5 : 5 + Math.max(0, middle - 262) * .08)) return;
    wait.current = phone ? .5 : .3;
    work.current = made.paint(x, z, y, season, key, phone ? 60 : 150);
  });
  return null;
}
