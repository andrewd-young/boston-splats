import * as T from "three";

// Bake a periodic stream function once. Rotating its spatial gradient
// produces eddies instead of independent random offsets per vertex.
export function windField(size: number, seed = 617) {
  const potential = new Float32Array(size * size);
  const bytes = new Uint8Array(size * size * 2);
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

// Renderer coordinates (map Z is negated). Integrate the slowly veering
// summer breeze without rotating the field around the world origin.
export function weather(seed = 617) {
  const size = 256;
  const noise = new T.DataTexture(windField(size, seed), size, size, T.RGFormat);
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  noise.generateMipmaps = true;
  noise.minFilter = T.LinearMipmapNearestFilter;
  noise.magFilter = T.LinearFilter;
  noise.needsUpdate = true;
  const velocity = new T.Vector2(3.2, 1.85);
  const drift = new T.Vector2();
  const seconds = { value: 0 };
  return {
    seed,
    coverage: 0.35,
    hazeDensity: { value: 0.00036 },
    uniforms: {
      windNoise: { value: noise },
      windVelocity: { value: velocity },
      windDrift: { value: drift },
      windTime: seconds,
    },
    advance(dt: number) {
      const t = (seconds.value += dt);
      const x = 3.2 + 0.68 * Math.sin(0.27 * t) + 0.32 * Math.sin(0.71 * t);
      const z = 1.85 + 0.64 * Math.sin(0.19 * t) - 0.32 * Math.sin(0.51 * t);
      drift.addScaledVector(velocity, dt * 0.5);
      velocity.set(x, z);
      drift.addScaledVector(velocity, dt * 0.5);
    },
  };
}
export const breeze = weather();
