import localFont from "next/font/local";

/**
 * Archivo, one family for the whole 2D site. Its width axis gives the display size its engineered look.
 * The file is cut to Latin and to the weights (400–620) and widths (100–114) in use, which halves it.
 * SIL Open Font License, see fonts/OFL.txt. Made from google/fonts ofl/archivo with fonttools (docs/architecture-v4.md).
 */
export const archivo = localFont({
  src: "./fonts/archivo-site-v1.woff2", variable: "--font-site", display: "swap", weight: "400 620",
  declarations: [{ prop: "font-stretch", value: "100% 114%" }],
});
