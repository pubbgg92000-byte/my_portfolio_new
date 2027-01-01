"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Item = { slug: string; title: string };

const pairs = (text: string) => { const plain = text.toLowerCase().replace(/[^a-z0-9]/g, ""); return new Set(Array.from({ length: Math.max(0, plain.length - 1) }, (_, i) => plain.slice(i, i + 2))); };

/** Share of letter pairs that two names have in common, from 0 to 1. */
const alike = (a: string, b: string) => { const x = pairs(a), y = pairs(b); return x.size && y.size ? 2 * [...x].filter((pair) => y.has(pair)).length / (x.size + y.size) : 0; };

/** On a wrong project address: the project whose name is closest to what was typed, or nothing. */
export function NearProject({ items }: { items: Item[] }) {
  const [near, setNear] = useState<Item>();
  useEffect(() => {
    const typed = location.pathname.match(/^\/projects\/([^/]+)/)?.[1];
    if (!typed) return;
    const [best] = items.map((item) => ({ item, score: Math.max(alike(typed, item.slug), alike(typed, item.title)) })).sort((a, b) => b.score - a.score);
    if (best && best.score >= .5) setNear(best.item);
  }, [items]);
  return <p className="near" role="status">{near ? <>Did you mean <Link href={`/projects/${near.slug}`}>{near.title}</Link>?</> : null}</p>;
}
