// Adapted from Mote's stones and skin stages (public/licenses/Mote.txt).
import { grade } from "../generation/geography.ts";
import { noise, type relief } from "./relief.ts";

type Field = ReturnType<typeof relief>;
export const patchSize = 8;
export const samples = 128;

// One independently seeded grid per size. Rejecting a stone never advances
// the random sequence for a neighbour or the next level.
function hash(x: number, z: number, salt: number) {
  let n = Math.imul(x, 73856093) ^ Math.imul(z, 19349663) ^ Math.imul(salt, 83492791);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// Pack the implicit surface parameters once per stone. The vertex shader
// projects a shared cap onto the exposed part of the field.
export const stride = 11;
export function groundSkin(field: Field, x: number, z: number, mask: Uint8ClampedArray) {
  const data: number[] = [];
  const cell = patchSize / samples;
  const open = (i: number, j: number) => mask[4 * (i + j * samples) + 3] === 255;
  for (const step of [8, 4, 2]) {
    const spacing = cell * step;
    const salt = step * 13;
    for (let j = 0; j < samples; j += step)
      for (let i = 0; i < samples; i += step) {
        const a = (x + i * cell) / spacing,
          b = (z + j * cell) / spacing;
        const u = (0.22 + 0.56 * hash(a, b, salt)) * step,
          v = (0.22 + 0.56 * hash(a, b, salt + 1)) * step;
        const ix = i + Math.floor(u),
          iz = j + Math.floor(v);
        if (!open(ix, iz)) continue;
        const px = x + (i + u) * cell,
          pz = z + (j + v) * cell;
        const bank = field.shoreline(px, pz);
        const exposed = 1 - field.density(px, pz);
        if (exposed < 0.19) continue;
        const patch = 0.16 + 1.48 * noise(px / (spacing * 6) + step, pz / (spacing * 6) - step);
        const share =
          exposed * exposed * (bank * 0.9 + (step === 8 ? 0.018 : step === 4 ? 0.15 : 0.42));
        if (hash(a, b, salt + 2) > patch * share) continue;
        const rim = step === 8 ? Math.max(0, bank - 0.86) * 6 : 0;
        const rx = spacing * (0.175 + 0.2 * hash(a, b, salt + 3)) * (1 + rim);
        const rz = rx * (0.5 + 0.46 * hash(a, b, salt + 4));
        const ry = rx * (0.32 + 0.34 * hash(a, b, salt + 5));
        const rotation = 6.283 * hash(a, b, salt + 6),
          co = Math.cos(rotation),
          si = Math.sin(rotation);
        const power = 2 + 2 * hash(a, b, salt + 7);
        const base = field.elevation(px, pz);
        const tint = hash(a, b, salt + 8);
        const moss = bank * hash(a, b, salt + 9);
        data.push(px, base + grade(pz) - 0.18 * ry, -pz, power, rx, ry, rz, co, si, tint, moss);
      }
  }
  return new Float32Array(data);
}
