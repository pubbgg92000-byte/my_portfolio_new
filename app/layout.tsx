import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { CommandPalette } from "@/components/command/command-palette";
import { buildPaletteItems } from "@/components/command/palette-items";
import { STALE_PAGE_SCRIPT } from "@/lib/stale-page";

const geist = Space_Grotesk({ subsets: ["latin"], variable: "--font-geist" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" });
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://arvind-dev.in";
const previewImage = "/og-image-v5.png";
const title = "Arvind M | Frontend Developer | Software Developer";
const description = "Frontend Developer specializing in Svelte, JavaScript, reusable UI components, responsive web applications, and practical automation with AI tools.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: title,
    template: "%s | Arvind",
  },
  description,
  applicationName: "Arvind Portfolio",
  authors: [{ name: "Mangalarapu Arvind" }],
  creator: "Mangalarapu Arvind",
  publisher: "Mangalarapu Arvind",
  keywords: [
    "Frontend Developer",
    "Software Developer",
    "Svelte",
    "JavaScript",
    "HTML",
    "CSS",
    "Tailwind CSS",
    "AI Automation",
    "n8n",
    "Portfolio",
    "Hyderabad",
  ],
  category: "portfolio",
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "/",
    siteName: "Arvind Portfolio",
    title,
    description: "Portfolio showcasing frontend projects, reusable UI components, responsive web applications, technical skills, and practical automation experience.",
    images: [
      {
        url: previewImage,
        width: 1200,
        height: 630,
        alt: "Engineering in motion. Arvind M, Frontend Developer and Product Builder, on a lit cable bridge at dusk with an orange car driving into the city.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [previewImage],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: "#050505",
  colorScheme: "dark",
};

const personJsonLd = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: "Mangalarapu Arvind",
  alternateName: "Arvind M",
  jobTitle: "Software Developer",
  url: siteUrl,
  email: "mailto:mangalarapuarvind@gmail.com",
  address: {
    "@type": "PostalAddress",
    addressLocality: "Hyderabad",
    addressCountry: "IN",
  },
  sameAs: [
    "https://github.com/pubbgg92000-byte",
    "https://www.linkedin.com/in/mangalarapu-arvind-dev/",
  ],
  knowsAbout: [
    "Frontend Development",
    "Svelte",
    "JavaScript",
    "AI Automation",
    "Reusable UI Components",
    "Modern Web Applications",
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning className={`${geist.variable} ${inter.variable} ${mono.variable}`}>
        <script dangerouslySetInnerHTML={{ __html: STALE_PAGE_SCRIPT }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd) }}
        />
        {children}
        <CommandPalette items={buildPaletteItems()} />
      </body>
    </html>
  );
}
