import type { Asset } from "@/content/projects/catalog-types";

/** The three stored widths, each named by its true size so small pictures are not mistaken for large ones. */
export function sources({ src, width }: Pick<Asset, "src" | "width">) {
  const base = encodeURI(src.replace(/\.webp$/, ""));
  const steps = [800, 1200].filter((step) => step < width).map((step) => `${base}-${step}.webp ${step}w`);
  return { src: encodeURI(src), srcSet: [...steps, `${encodeURI(src)} ${width}w`].join(", ") };
}
