import type { Site, Wall } from "../generation/geography.ts";

// Two-metre probes on a fixed world lattice. Integrate the projected width of
// each wall in short strips so splitting a frontage doesn't multiply its shade.
// Cover a 60 m view plus the 30 m walk between captures and normal offset.
export const gridSize = 96;
// Stack two RGBA planes in one sampler. First store total wall, brick,
// crown optical depth and mean height. Then store the horizontal first
// moments pointing toward walls and crowns in map coordinates.
export const planeSize = gridSize * gridSize * 4;
const wallRadius = 26,
  crownRadius = 10;
const wallLimit = gridSize + wallRadius + 2,
  crownLimit = gridSize + crownRadius + 2;
export function skylight(
  walls: Wall[],
  sites: Site[],
  x: number,
  z: number,
  field: Float32Array,
  previous?: { field: Float32Array; left: number; bottom: number },
) {
  field.fill(0);
  const left = Math.floor(x / 2) - gridSize / 2,
    bottom = Math.floor(z / 2) - gridSize / 2;
  // Static occluders live on the same lattice after every camera move.
  // In overlapping rows only one end can contain newly exposed probes.
  const shiftX = previous ? previous.left / 2 - left : gridSize;
  const shiftZ = previous ? previous.bottom / 2 - bottom : gridSize;
  const firstRow = Math.max(0, shiftZ),
    endRow = Math.min(gridSize, gridSize + shiftZ);
  const firstColumn = Math.max(0, shiftX),
    endColumn = Math.min(gridSize, gridSize + shiftX);
  function scatter(
    cx: number,
    cz: number,
    r: number,
    height: number,
    width: number,
    nx: number,
    nz: number,
    brick: boolean,
    clearance?: number[],
  ) {
    const u = cx / 2 - left - 0.5,
      v = cz / 2 - bottom - 0.5;
    const startX = Math.max(0, Math.ceil(u - r / 2)),
      endX = Math.min(gridSize - 1, Math.floor(u + r / 2)),
      endZ = Math.min(gridSize - 1, Math.floor(v + r / 2));
    for (let j = Math.max(0, Math.ceil(v - r / 2)); j <= endZ; j++) {
      const reuse = j >= firstRow && j < endRow;
      const begin = reuse && shiftX < 0 ? Math.max(startX, endColumn) : startX;
      const end = reuse && shiftX >= 0 ? Math.min(endX, firstColumn - 1) : endX;
      for (let i = begin; i <= end; i++) {
        const dx = (i - u) * 2,
          dz = (j - v) * 2,
          d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        const k = 4 * (j * gridSize + i),
          fade = 1 - d2 / (r * r);
        const moment = k + planeSize;
        if (!width) {
          // Match the 16 directional clearances used by the branch skeleton.
          if (clearance) {
            const sector = Math.round((Math.atan2(-dz, dx) * 8) / Math.PI) & 15;
            const limit = clearance[sector] + 0.8;
            if (d2 > limit * limit) continue;
          }
          const density = fade * fade;
          const angular = density / Math.sqrt(d2 + 9);
          field[k + 2] += density;
          field[moment + 2] -= dx * angular;
          field[moment + 3] -= dz * angular;
          continue;
        }
        // Projected solid angle, softened by the probe footprint near a wall.
        const facing = dx * nx + dz * nz;
        if (facing < -1) continue;
        const span = (width * (Math.max(0, facing) + 1)) / (d2 + 4);
        const elevation = height / Math.sqrt(height * height + d2 + 4);
        const weight = (span * elevation * fade * fade) / Math.PI;
        const angular = weight / Math.sqrt(d2 + 4);
        field[moment] -= dx * angular;
        field[moment + 1] -= dz * angular;
        field[k] += weight;
        if (brick) field[k + 1] += weight;
        field[k + 3] += weight * height;
      }
    }
  }
  for (const { a, b, top, base, kind } of walls) {
    if (
      base ||
      top <= 0 ||
      Math.min(a[0], b[0]) > x + wallLimit ||
      Math.max(a[0], b[0]) < x - wallLimit ||
      Math.min(a[1], b[1]) > z + wallLimit ||
      Math.max(a[1], b[1]) < z - wallLimit
    )
      continue;
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      length = Math.hypot(dx, dz),
      steps = Math.ceil(length / 2);
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      scatter(
        a[0] + dx * t,
        a[1] + dz * t,
        wallRadius,
        top,
        length / steps,
        dz / length,
        -dx / length,
        kind === "brick" || kind === "shop",
      );
    }
  }
  for (const s of sites)
    if (s.kind === "tree" && Math.abs(s.x - x) < crownLimit && Math.abs(s.z - z) < crownLimit)
      scatter(
        s.x,
        s.z,
        Math.min(crownRadius, s.radius * (s.habit === "fastigiate" ? 0.62 : 1.8)),
        0,
        0,
        0,
        0,
        false,
        s.crownSpace,
      );
  for (let k = 0; k < planeSize; k += 4) {
    const walls = Math.max(0.001, field[k]),
      crowns = Math.max(0.001, field[k + 2]);
    field[k + 3] /= walls * 40;
    // Mean directions keep overlapping sources bounded and opposing ones cancel.
    const m = k + planeSize;
    field[m] /= walls;
    field[m + 1] /= walls;
    field[m + 2] /= crowns;
    field[m + 3] /= crowns;
  }
  if (previous && firstColumn < endColumn) {
    const shift = 4 * (shiftZ * gridSize + shiftX);
    const length = 4 * (endColumn - firstColumn);
    for (let j = firstRow; j < endRow; j++) {
      const dest = 4 * (j * gridSize + firstColumn);
      for (let k = dest; k <= dest + planeSize; k += planeSize) {
        field.set(previous.field.subarray(k - shift, k - shift + length), k);
      }
    }
  }
  return [left * 2, bottom * 2];
}

// Encode signed directions around exact zero. Use optical depth before
// quantization so a second layer can still reduce light below a dense crown.
export function encodeProbes(field: Float32Array, bytes: Uint8Array) {
  for (let k = 0; k < planeSize; k += 4) {
    bytes[k] = Math.round(255 * Math.min(1, field[k]));
    bytes[k + 1] = Math.round(255 * Math.min(1, field[k + 1]));
    bytes[k + 2] = Math.round(255 * (1 - Math.exp(-1.35 * field[k + 2])));
    bytes[k + 3] = Math.round(255 * Math.min(1, field[k + 3]));
  }
  for (let k = planeSize; k < bytes.length; k++) bytes[k] = 128 + Math.round(127 * field[k]);
}
