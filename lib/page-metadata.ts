import type { Metadata } from "next";

type ShareImage = { url: string; width: number; height: number; type: string; alt: string };

const siteImage: ShareImage = {
  url: "/og-image-v5.png", width: 1200, height: 630, type: "image/png",
  alt: "Engineering in motion. Arvind M, Frontend Developer and Product Builder, on a lit cable bridge at dusk with an orange car driving into the city.",
};
/** Photo of the real 3D world. Use a new file name when it changes: files in /images are cached for a year. */
export const worldImage: ShareImage = {
  url: "/images/3d/share-card-v1.jpg", width: 1200, height: 630, type: "image/jpeg",
  alt: "White three-storey mansion with a green dome and a fountain, captioned: Walk through my portfolio, Arvind M.",
};

/**
 * Search and link preview details for a page. Every page except home needs this: Next.js fills missing link preview
 * details from the root layout, so the page would be shared with the home page's title and address.
 * Pass `image: null` when the route has its own opengraph-image file.
 */
export function pageMetadata({ title, description, path, image = siteImage }: { title: string; description: string; path: string; image?: ShareImage | null }): Metadata {
  const shared = { title: `${title} | Arvind`, description };
  return {
    title, description,
    alternates: { canonical: path },
    openGraph: { type: "website", locale: "en_US", siteName: "Arvind Portfolio", url: path, ...shared, ...(image && { images: [image] }) },
    twitter: { card: "summary_large_image", ...shared, ...(image && { images: [{ url: image.url, alt: image.alt }] }) },
  };
}
