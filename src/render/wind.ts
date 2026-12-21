// Bake a periodic stream function once. Rotating its spatial gradient
// produces eddies instead of independent random offsets per vertex.
export function windField(size: number) {
  const potential = new Float32Array(size * size);
  const bytes = new Uint8Array(size * size * 2);
  let seed = 617;
  const fade = (t: number) => t * t * t * (t * (6 * t - 15) + 10);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  for (const cells of [8, 16, 32, 64]) {
    const lattice = Float32Array.from({ length: cells * cells }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2 ** 32 - 0.5;
    });
    const sample = (x: number, y: number) => lattice[(y % cells) * cells + (x % cells)];
    const weight = (8 / cells) ** 1.5;
    for (let y = 0; y < size; y++) {
      const v = (y * cells) / size,
        j = Math.floor(v);
      for (let x = 0; x < size; x++) {
        const u = (x * cells) / size,
          i = Math.floor(u),
          t = fade(u - i);
        const row = (k: number) => lerp(sample(i, k), sample(i + 1, k), t);
        potential[y * size + x] += weight * lerp(row(j), row(j + 1), fade(v - j));
      }
    }
  }
  const at = (x: number, y: number) => potential[((y + size) % size) * size + ((x + size) % size)];
  const encode = (delta: number) => Math.round(127.5 + 127.5 * Math.tanh((delta * size) / 16));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = 2 * (y * size + x);
      bytes[i] = encode(at(x, y + 1) - at(x, y - 1));
      bytes[i + 1] = encode(at(x - 1, y) - at(x + 1, y));
    }
  }
  return bytes;
}
