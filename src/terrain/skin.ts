// Adapted from Mote's stones and skin stages (public/licenses/Mote.txt).
import { grade } from "../generation/geography.ts";
import { noise, type relief } from "./relief.ts";

type Field = ReturnType<typeof relief>;
export const patchSize = 8;
export const samples = 128;

// One independently seeded grid per size. Rejecting a stone never advances
// the random sequence for a neighbor or the next level.
function hash(x: number, z: number, salt: number) {
  let n = Math.imul(x, 73856093) ^ Math.imul(z, 19349663) ^ Math.imul(salt, 83492791);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// Pack the implicit surface parameters once per stone. The vertex shader
// projects a shared cap onto the exposed part of the field.
export const stride = 11;
// The mask marks lawn in black, loose path shoulders in red and gravel in blue.
// With `tread`, scatter loose stones over the gravel instead of the banks.
export function groundSkin(
  field: Field,
  x: number,
  z: number,
  mask: Uint8ClampedArray,
  tread = false,
) {
  const data: number[] = [];
  const cell = patchSize / samples;
  const open = (i: number, j: number) => mask[4 * (i + j * samples) + 3] === 255;
  for (const step of tread ? [2, 1] : [8, 4, 2]) {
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
        // Red-only cells are on the loose path shoulder. Use the two
        // smaller classes here, including inland patches away from water.
        const pixel = 4 * (ix + iz * samples);
        if (tread !== (mask[pixel + 2] > 0 && mask[pixel] === 0)) continue;
        const margin = mask[pixel] > 0 && mask[pixel + 1] === 0;
        if (margin && step === 8) continue;
        const bank = margin || tread ? 0 : field.shoreline(px, pz);
        if (!bank && !margin && !tread) continue;
        const exposed = margin || tread ? 1 : 1 - field.density(px, pz);
        if (exposed < 0.19) continue;
        const patch = 0.16 + 1.48 * noise(px / (spacing * 6) + step, pz / (spacing * 6) - step);
        const share = tread
          ? step === 2
            ? 0.07
            : 0.19
          : margin
            ? patch * (step === 4 ? 0.16 : 0.13)
            : exposed * exposed * bank * (step === 8 ? 0.92 : step === 4 ? 1.05 : 1.32);
        // Traffic sweeps loose stones into drifts.
        if (hash(a, b, salt + 2) > (tread ? patch * patch : patch) * share) continue;
        const rim = step === 8 ? Math.max(0, bank - 0.86) * 6 : 0;
        const rx =
          (margin || tread ? 0.76 : 1) * spacing * (0.175 + 0.2 * hash(a, b, salt + 3)) * (1 + rim);
        const pad = Math.ceil(rx / cell);
        if (
          (ix >= pad && !open(ix - pad, iz)) ||
          (ix + pad < samples && !open(ix + pad, iz)) ||
          (iz >= pad && !open(ix, iz - pad)) ||
          (iz + pad < samples && !open(ix, iz + pad))
        )
          continue;
        const rz = rx * (0.5 + 0.46 * hash(a, b, salt + 4));
        const ry = rx * (0.32 + 0.34 * hash(a, b, salt + 5));
        const rotation = 6.283 * hash(a, b, salt + 6),
          co = Math.cos(rotation),
          si = Math.sin(rotation);
        // Exponents near one leave the flat faces of crushed stone.
        const power = (tread ? 1.15 : 2) + (tread ? 0.7 : 2) * hash(a, b, salt + 7);
        const base = field.elevation(px, pz);
        const tint = (tread ? 0.7 : 0) + (tread ? 1.3 : 1) * hash(a, b, salt + 8);
        const moss = bank * hash(a, b, salt + 9);
        data.push(px, base + grade(px, pz) - 0.18 * ry, -pz, power, rx, ry, rz, co, si, tint, moss);
      }
  }
  return new Float32Array(data);
}
