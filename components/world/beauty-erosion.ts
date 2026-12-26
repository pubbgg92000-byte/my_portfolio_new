/** A rainfall pass on the unwrapped ridge. Rows run from the shoreline to the crest.
 * Route runoff down the steepest of three neighbours, carrying sediment to the foot.
 * Keep the skyline fixed so the analytic water reflection still matches it. */
export function erodeSlope(height: Float32Array, columns: number, rows: number) {
  const water = new Float32Array(height.length).fill(1);
  const sediment = new Float32Array(height.length);
  const channels = new Float32Array(height.length);
  for (let row = rows - 1; row > 0; row--) {
    for (let col = 0; col < columns; col++) {
      const i = col * rows + row;
      let next = i - 1;
      let drop = height[i] - height[next];
      for (const side of [-1, 1]) {
        if (col + side < 0 || col + side >= columns) continue;
        const j = i + side * rows - 1;
        const grade = (height[i] - height[j]) * Math.SQRT1_2;
        if (grade > drop) { next = j; drop = grade; }
      }
      const flow = Math.sqrt(water[i]);
      const capacity = Math.max(0, drop) * flow * .16;
      // Cap both deposition and cutting to keep successive contours in order.
      const cut = row === rows - 1 ? 0 : Math.max(
        -.5 * (height[i + 1] - height[i]),
        Math.min(.38 * (height[i] - height[i - 1]), capacity - sediment[i]),
      );
      height[i] -= cut;
      channels[i] = Math.min(1, (flow - 1) * .48);
      water[next] += water[i] * .92;
      sediment[next] += sediment[i] + cut;
    }
  }
  return channels;
}
