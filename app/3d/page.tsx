import type { Metadata } from "next";
import { StudioShell } from "@/components/studio/studio-shell";
import { Directory } from "@/components/world/directory";
import styles from "@/components/world/world.module.css";

export const metadata: Metadata = {
  title: "3D Portfolio",
  description: "Explore Arvind's projects, skills, journey, experiments, and contact details through a cinematic interactive 3D portfolio.",
  alternates: { canonical: "/3d" },
};

export default function StudioPage() {
  return (
    <StudioShell>
      <main className={styles.fallback}><Directory standalone /></main>
    </StudioShell>
  );
}
