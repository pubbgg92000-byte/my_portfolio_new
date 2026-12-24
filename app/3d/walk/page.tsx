"use client";

import { useEffect, useRef } from "react";
import { mountWalk } from "../../../components/world/walk";

export default function WalkPage() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => mountWalk(root.current!),[]);
  return <div ref={root} />;
}
