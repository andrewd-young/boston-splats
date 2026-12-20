import assert from "node:assert/strict";
import { test } from "node:test";
import { cells, terrainIndices } from "../src/terrain.ts";

test("terrain rings cover the ground with matching edges at the level change", () => {
  const { indices, ring } = terrainIndices();
  const side = cells + 1;
  const boundary = new Set<number>();
  const width = 2 * cells + 1;
  function patch(start: number, end: number, scale: number) {
    let area = 0;
    for (let i = start; i < end; i += 3) {
      const ids = [indices[i], indices[i + 1], indices[i + 2]];
      const x = ids.map((id) => ((id % side) - cells / 2) * scale);
      const z = ids.map((id) => (Math.floor(id / side) - cells / 2) * scale);
      const twice = (x[2] - x[0]) * (z[1] - z[0]) - (x[1] - x[0]) * (z[2] - z[0]);
      assert.ok(twice > 0);
      area += twice / 2;
      const v = x.map((a, k) => a + cells + width * (z[k] + cells));
      for (let k = 0; k < 3; k++) {
        const a = v[k],
          b = v[(k + 1) % 3];
        if (!boundary.delete(b * width * width + a)) boundary.add(a * width * width + b);
      }
    }
    return area;
  }
  assert.equal(patch(ring, indices.length, 1), (cells * cells) / 4);
  assert.equal(patch(0, ring, 1), (cells * cells * 3) / 4);
  assert.equal(patch(0, ring, 2), cells * cells * 3);
  // Only the outside perimeter remains after opposite winding cancels.
  assert.equal(boundary.size, 2 * cells);
  for (const edge of boundary) {
    const v = edge % (width * width);
    assert.ok(v % width === 0 || v % width === width - 1 || v < width || v >= width * (width - 1));
  }
});
