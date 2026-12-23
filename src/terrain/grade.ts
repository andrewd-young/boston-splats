import grid from "../../data/grade.json" with { type: "json" };

import detail from "../../data/mission-hill/grade.json" with { type: "json" };
export const { left } = grid;
export const { step, bottom } = detail;
export const coarse = grid.step;
const right = detail.left + step * (detail.width - 1);
const top = bottom + step * (detail.heights.length / detail.width - 1);
export const width = (right - left) / step + 1;
export const rows =
  (grid.bottom + coarse * (grid.heights.length / grid.width - 1) - bottom) / step + 1;
export const heights = new Float32Array(rows * width);

export function refined(x: number, z: number) {
  return x >= detail.left && z <= top;
}

// Upsample the existing planes exactly so the shader and walker share one texture.
// Blend the measured patch at the two edges adjoining earlier districts.
const baseGrid = Float32Array.from(grid.heights, (cm) => cm / 100);
for (let j = 0; j < rows; j++)
  for (let i = 0; i < width; i++) {
    const x = left + i * step,
      z = bottom + j * step;
    const h = sample(baseGrid, grid.width, grid.bottom, coarse, x, z);
    let value = h;
    if (refined(x, z)) {
      const weight = Math.min(1, (x - detail.left) / 128, (top - z) / 128);
      const measured = detail.heights[j * detail.width + (x - detail.left) / step] / 100;
      value += weight * (measured - h);
    }
    heights[j * width + i] = value;
  }
export function grade(x: number, z: number) {
  return sample(heights, width, bottom, step, x, z);
}

// Each cell has two planar halves divided along x + z = constant.
// Clamp the distant skyline to the outer samples.
function sample(
  heights: Float32Array,
  width: number,
  bottom: number,
  step: number,
  x: number,
  z: number,
) {
  const rows = heights.length / width;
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
