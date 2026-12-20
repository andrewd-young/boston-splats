import { FACADE, SPLAT_BYTES } from "./world.ts";
export const FACADE_RANGE = 32;
// Bounds for consecutive batches of packed Rust splats. Merge adjacent visible draw calls.
export function partition(points: Uint8Array, mesh = false) {
  const count = points.length / SPLAT_BYTES;
  const pos = new Float32Array(points.buffer, points.byteOffset, points.length / 4),
    groups = [];
  const batchSize = mesh ? 2046 : 2048;
  for (let i = 0; i < count; i += batchSize) {
    const end = Math.min(i + batchSize, count);
    let lawn = !mesh,
      facade = false;
    let x0 = Infinity,
      x1 = -Infinity,
      y0 = Infinity,
      y1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity;
    for (let j = i; j < end; j++) {
      const tag = points[j * SPLAT_BYTES + 23];
      lawn &&= tag === 4;
      facade ||= !mesh && (tag & FACADE) !== 0;
      const x = pos[j * (SPLAT_BYTES / 4)],
        y = pos[j * (SPLAT_BYTES / 4) + 1],
        z = pos[j * (SPLAT_BYTES / 4) + 2];
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
    }
    groups.push({
      i,
      end,
      lawn,
      facade,
      halfX: (x1 - x0) / 2,
      halfZ: (z1 - z0) / 2,
      x: (x0 + x1) / 2,
      y: (y0 + y1) / 2,
      z: (z0 + z1) / 2,
      r: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 1.2,
    });
  }
  return groups;
}
export interface Camera {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  eye?: number;
}
export function drawVisible(
  groups: ReturnType<typeof partition>,
  camera: Camera,
  aspect: number,
  assembling: boolean,
  submit: (first: number, count: number, instances: number) => void,
) {
  const { x, z, yaw, pitch } = camera;
  const s = Math.sin(yaw),
    c = Math.cos(yaw),
    u = Math.sin(pitch),
    v = Math.cos(pitch);

  const ky = 0.5 / 0.86,
    kx = ky * aspect;
  const ax = Math.hypot(1, kx),
    ay = Math.hypot(1, ky);
  let instances = 1;
  let from = -1,
    to = 0;
  for (const group of groups) {
    const dx = group.x - x,
      dy = group.y - (camera.eye ?? 1.8 - 0.003 * z),
      dz = group.z - z;
    const forward = s * dx + c * dz,
      depth = v * forward + u * dy;
    // Allow for 11 m horizontal and 28 m vertical drift while splats are in flight.
    const r = group.r + (assembling ? 31 : 0);
    if (
      (group.lawn && dx * dx + dz * dz > (26 + group.r) ** 2) ||
      depth + r < 0.1 ||
      Math.abs(c * dx - s * dz) > depth * kx + r * ax ||
      Math.abs(v * dy - u * forward) > depth * ky + r * ay
    ) {
      if (from >= 0) submit(from, to - from, instances);
      from = -1;
    } else {
      // Tall walls inflate the frustum sphere. Use the actual plan bounds
      // for refinement, so distant rooflines cost no extra instances.
      const near =
        group.facade &&
        Math.max(0, Math.abs(dx) - group.halfX) ** 2 +
          Math.max(0, Math.abs(dz) - group.halfZ) ** 2 <
          FACADE_RANGE ** 2;
      const copies = near ? 9 : 1;
      if (from >= 0 && copies !== instances) {
        submit(from, to - from, instances);
        from = -1;
      }
      instances = copies;
      if (from < 0) from = group.i;
      to = group.end;
    }
  }
  if (from >= 0) submit(from, to - from, instances);
}
