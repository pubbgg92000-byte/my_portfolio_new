import { useEffect, useMemo } from "react";
import { type BufferGeometry, CanvasTexture, PlaneGeometry, SRGBColorSpace } from "three";
import { isPhone } from "./quality";
import { releaseCanvas } from "./textures";
import { useDispose } from "./use-dispose";

/** One picture or sign. `draw` runs once without the picture and again when all pictures have loaded. */
export type AtlasCell = { src?: string; draw: (g: CanvasRenderingContext2D, picture: HTMLImageElement | null) => void };
export type AtlasLayout = { width: number; height: number; columns: number; count: number };

const load = (src: string) => new Promise<HTMLImageElement | null>((resolve) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => resolve(null);
  image.src = src;
});

/** The 800 px copy of a project or experiment picture: sharp enough for a sign, small enough for a phone. */
export const signPicture = (src: string) => encodeURI(src.replace(/\.webp$/, "-800.webp"));

/** Fills a box with a picture, keeping its proportions and its top edge (screenshots start with their header). */
export function coverPicture(g: CanvasRenderingContext2D, picture: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / picture.naturalWidth, h / picture.naturalHeight), sw = w / scale, sh = h / scale;
  g.drawImage(picture, (picture.naturalWidth - sw) / 2, 0, sw, sh, x, y, w, h);
}

/**
 * Many pictures and signs on one texture, so a whole street of them is a single draw call.
 * Pass a constant `cells` array: it is read when the component mounts.
 */
export function usePictureAtlas(cells: AtlasCell[], { width, height, columns, count }: AtlasLayout) {
  const atlas = useMemo(() => {
    const scale = isPhone() ? .5 : 1;
    const canvas = document.createElement("canvas");
    canvas.width = width * columns * scale; canvas.height = height * Math.ceil(count / columns) * scale;
    const g = canvas.getContext("2d")!;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace; texture.anisotropy = 8;
    const paint = (pictures: (HTMLImageElement | null)[]) => {
      cells.forEach((cell, i) => {
        g.save();
        g.scale(scale, scale); g.translate((i % columns) * width, Math.floor(i / columns) * height);
        g.beginPath(); g.rect(0, 0, width, height); g.clip();
        cell.draw(g, pictures[i] ?? null);
        g.restore();
      });
      texture.needsUpdate = true;
    };
    paint([]);
    return { texture, paint };
  }, [cells, width, height, columns, count]);
  useEffect(() => {
    let live = true;
    // One repaint for all of them: every repaint uploads the whole texture again.
    void Promise.all(cells.map((cell) => cell.src ? load(cell.src) : null)).then((pictures) => { if (live) { atlas.paint(pictures); releaseCanvas(atlas.texture); } });
    return () => { live = false; };
  }, [atlas, cells]);
  useDispose(() => atlas.texture.dispose(), [atlas]);
  return atlas.texture;
}

/** A flat panel showing part of cell `index`: `part` is [x, y, w, h] in the cell's own pixels, from its top left. */
export function atlasPanel(w: number, h: number, layout: AtlasLayout, index: number, part: [number, number, number, number]): BufferGeometry {
  const g = new PlaneGeometry(w, h), uv = g.getAttribute("uv"), rows = Math.ceil(layout.count / layout.columns);
  const [px, py, pw, ph] = part, W = layout.width * layout.columns, H = layout.height * rows;
  const x = (index % layout.columns) * layout.width + px, y = Math.floor(index / layout.columns) * layout.height + py;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * pw) / W, 1 - (y + (1 - uv.getY(i)) * ph) / H);
  return g;
}

/** One line of text, shrunk to fit `width`. Set the colour and alignment first. */
export function fitText(g: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, size: number, weight: number, family: string) {
  g.font = `${weight} ${size}px ${family}`;
  const fit = Math.min(1, width / g.measureText(text).width);
  if (fit < 1) g.font = `${weight} ${Math.floor(size * fit)}px ${family}`;
  g.fillText(text, x, y);
}
