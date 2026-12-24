// Periodic value noise. Sample successive octaves on the same texel
// centres, including the last cell across the repeat boundary.
export function cloudNoise(size: number, volume: boolean, seed: number) {
  const depth = volume ? size : 1;
  const values = new Float32Array(size * size * depth);
  let weight = 1,
    total = 0;
  for (let n = volume ? 4 : 8; n <= size / 2; n *= 2) {
    const grid = Float32Array.from({ length: n * n * (volume ? n : 1) }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    });
    const fade = (x: number) => x * x * (3 - 2 * x);
    const mix = (a: number, b: number, f: number) => a + (b - a) * f;
    const scale = n / size,
      mask = n - 1;
    for (let z = 0, k = 0; z < depth; z++) {
      const w = z * scale,
        iz = w | 0,
        fz = fade(w - iz);
      for (let y = 0; y < size; y++) {
        const v = y * scale,
          iy = v | 0,
          fy = fade(v - iy);
        for (let x = 0; x < size; x++) {
          const u = x * scale,
            ix = u | 0,
            fx = fade(u - ix);
          const row = (a: number) => mix(grid[a + ix], grid[a + ((ix + 1) & mask)], fx);
          const layer = (a: number) => mix(row(a + iy * n), row(a + ((iy + 1) & mask) * n), fy);
          const lo = layer(iz * n * n);
          values[k++] += weight * (volume ? mix(lo, layer(((iz + 1) & mask) * n * n), fz) : lo);
        }
      }
    }
    total += weight;
    weight *= 0.56;
  }
  return Uint8Array.from(values, (v) => Math.round((255 * v) / total));
}
