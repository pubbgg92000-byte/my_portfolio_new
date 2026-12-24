import { worldMetadata } from "@/lib/world-metadata";

export const metadata = worldMetadata({
  title: "3D Museum Walk",
  description: "A lightweight 3D museum of Arvind's projects, skills and career that also runs on slower devices.",
  path: "/3d/walk",
});

export default function WalkLayout({ children }: { children: React.ReactNode }) {
  return children;
}
