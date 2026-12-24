import type { Metadata } from "next";

/** Photo of the real world. Use a new file name when it changes: files in /images are cached for a year. */
const image = {
  url: "/images/3d/share-card-v1.jpg", width: 1200, height: 630, type: "image/jpeg",
  alt: "White three-storey mansion with a green dome and a fountain, captioned: Walk through my portfolio, Arvind M.",
};

/** Search and link preview details for the 3D pages. Without their own, pages inherit the home page's card and address. */
export function worldMetadata({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  return {
    title, description,
    alternates: { canonical: path },
    openGraph: { type: "website", locale: "en_US", siteName: "Arvind Portfolio", url: path, title: `${title} | Arvind`, description, images: [image] },
    twitter: { card: "summary_large_image", title: `${title} | Arvind`, description, images: [{ url: image.url, alt: image.alt }] },
  };
}
