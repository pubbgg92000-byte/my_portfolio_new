// All coordinates are in metres. The spring winds between the two existing
// trees at (-86.7,5.3) and (-90.8,1.6) and flows north into the pond.
export const brookX = (z: number) => -88.4 + .55 * Math.sin((z + 3) * .47);
export const brookWidth = (z: number) => 1.18 + .18 * Math.cos(z * .68);
export const bridge = { x: -88.4, z: 8.3, half: 3.8, width: 2.65 };
export const arch = (x: number) => .08 + .56 * Math.max(0, 1 - ((x - bridge.x) / bridge.half) ** 2);
export const rails = [-1, 1].map(sign => ({
  minX: bridge.x - 3.6, maxX: bridge.x + 3.6,
  minZ: bridge.z + sign * 1.25 - .08, maxZ: bridge.z + sign * 1.25 + .08,
}));

// Domed stepping stones are height surfaces. Taller boulders stop a walker.
export const stones = [
  [-90.5, -7.2, .85, 1.1], [-86.8, -6.4, .75, .48], [-91.1, -.3, .69, .45],
  [-86.3, -.2, .97, 1.12], [-90.65, 5.4, .86, .54], [-85.6, 11.1, .86, .62],
  [-90.35, 11.45, .87, 1.35], [-87.35, 11.35, .8, 1.06],
  [-83.5, -6.6, 1.05, .64], [-81.8, -6.4, .68, .34],
  [-73.5, -6.4, .95, .56], [-71.8, -6.9, .72, .88],
  [-62.4, -14, 1.17, 1.05], [-63.7, -12.6, .72, .42],
  [-94.3, -15.6, .92, .54], [-95.4, -17.5, 1.05, 1.34],
].map(([x,z,radius,height]) => ({ x,z,radius,height }));
export const boulders = stones.filter(s => s.height > .7);
export const stepHeight = (height: number, fraction: number) =>
  height * Math.min(1, Math.max(0, (1 - fraction) / .72));

export function banks(x: number, z: number) {
  if (x < -97 || x > -60 || z < -20 || z > 14) return 0;
  if (Math.abs(z - bridge.z) <= bridge.width / 2 && Math.abs(x - bridge.x) <= bridge.half) return arch(x);
  for (const s of stones) {
    if (s.height > .7 || Math.abs(s.x - x) > s.radius) continue;
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < s.radius) return stepHeight(s.height, d / s.radius);
  }
  return 0;
}
