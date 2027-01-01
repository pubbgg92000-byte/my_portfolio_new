import type { Viewport } from "next";
import { archivo } from "./fonts";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";
import { Buddy } from "./buddy/buddy";
import { Morph } from "./morph";
import { Reveal } from "./reveal";
import "./site.css";

/** Browser bars and form controls match the paper background. Pages of the 2D site export this as `viewport`. */
export const siteViewport: Viewport = { themeColor: "#f4f2ed", colorScheme: "light" };

/** Header, main and footer of every 2D page. All V4 styles hang off `.site`, so the 3D world is not affected. */
export function SiteShell({ children, home = false }: { children: React.ReactNode; home?: boolean }) {
  return (
    <div className={`site ${archivo.variable}`}>
      <a className="skip" href="#content">Skip to content</a>
      <SiteHeader home={home} />
      <main id="content" tabIndex={-1}>{children}</main>
      <SiteFooter drive={home} />
      <Buddy />
      <Reveal />
      <Morph />
    </div>
  );
}
