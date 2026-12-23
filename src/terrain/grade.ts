import grid from "../../data/grade.json" with { type: "json" };

export const { left, bottom, step, width } = grid;
export const heights = Float32Array.from(grid.heights, (cm) => cm / 100);
export const rows = heights.length / width;

// Each cell has two planar halves divided along x + z = constant.
// Clamp the distant skyline to the outer samples.
export function grade(x: number, z: number) {
  const u = Math.max(0, Math.min(width - 1, (x - left) / step));
  const v = Math.max(0, Math.min(rows - 1, (z - bottom) / step));
  const i = Math.min(width - 2, Math.floor(u)),
    j = Math.min(rows - 2, Math.floor(v));
  const k = j * width + i,
    a = u - i,
    b = v - j;
  const lower = a + b <= 1;
  const base = lower ? heights[k] : heights[k + width + 1];
  return (
    base +
    (heights[k + 1] - base) * (lower ? a : 1 - b) +
    (heights[k + width] - base) * (lower ? b : 1 - a)
  );
}
