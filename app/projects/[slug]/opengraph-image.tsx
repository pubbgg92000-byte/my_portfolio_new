import { ImageResponse } from "next/og";
import { CATEGORY_LABEL } from "@/content/projects/catalog-types";
import { catalog, findProject } from "@/content/projects/catalog";
import { site } from "@/content/site";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Project preview card";
export const generateStaticParams = () => catalog.map(({ slug }) => ({ slug }));

const INK = "#171815", MUTED = "#5f625c", OXIDE = "#d34722";

export default async function OpenGraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const project = findProject((await params).slug);
  const title = project?.title ?? "Project";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "60px 68px", background: "#f4f2ed", color: INK, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28 }}>
          <span style={{ fontWeight: 700 }}>{site.name}</span>
          <span style={{ color: MUTED }}>{project ? `${CATEGORY_LABEL[project.category]} project` : "Portfolio"}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
          <span style={{ fontSize: title.length > 20 ? 86 : 124, fontWeight: 700, lineHeight: .95, letterSpacing: -5, maxWidth: 1060 }}>{title}</span>
          <span style={{ fontSize: 34, lineHeight: 1.35, color: MUTED, maxWidth: 940 }}>{project?.summary ?? ""}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 26, borderTop: `3px solid ${OXIDE}`, paddingTop: 26 }}>
          <span>{project?.stack.slice(0, 4).join(", ") ?? ""}</span>
          <span style={{ color: MUTED }}>arvind-dev.in</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
