"use client";

import { useEffect, useRef, useState } from "react";
import type { Asset } from "@/content/projects/catalog-types";
import { sources } from "./sources";

/** Drawn when a project has no picture, or when its picture does not arrive. Always says that it is a cover. */
export function Cover({ title, kind, small = false }: { title: string; kind: string; small?: boolean }) {
  return (
    <div className={`cover${small ? " cover-small" : ""}`} role="img" aria-label={`Typographic cover for ${title}. No screenshot.`}>
      <strong>{title}</strong>
      {small ? null : <span>{kind}. Typographic cover, no screenshot.</span>}
    </div>
  );
}

type ShotProps = { asset?: Asset; title: string; kind: string; sizes: string; priority?: boolean; small?: boolean; decorative?: boolean };

export function Shot({ asset, title, kind, sizes, priority = false, small = false, decorative = false }: ShotProps) {
  const image = useRef<HTMLImageElement>(null);
  const [failed, setFailed] = useState(false);
  // The picture can fail before React listens.
  useEffect(() => { if (image.current?.complete && !image.current.naturalWidth) setFailed(true); }, []);
  if (!asset || failed) return <Cover title={title} kind={kind} small={small} />;
  return (
    <img
      ref={image} {...sources(asset)} sizes={sizes} width={asset.width} height={asset.height} alt={decorative ? "" : asset.alt}
      loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : undefined} decoding="async" onError={() => setFailed(true)}
    />
  );
}
