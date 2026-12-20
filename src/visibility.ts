import { SPLAT_BYTES } from "./world.ts";
// Bounds for consecutive batches of packed Rust splats. Merge adjacent visible draw calls.
export function partition(points: Uint8Array, events?: Set<number>) {
  const count = points.length / SPLAT_BYTES;
  const dates = new Uint16Array(points.buffer, points.byteOffset, points.length / 2);
  const pos = new Float32Array(points.buffer, points.byteOffset, points.length / 4),
    groups = [];
  for (let i = 0; i < count; i += 2048) {
    let a = Infinity,
      b = -Infinity;
    const end = Math.min(i + 2048, count);
    let x0 = Infinity,
      x1 = -Infinity,
      y0 = Infinity,
      y1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity;
    for (let j = i; j < end; j++) {
      const offset = j * (SPLAT_BYTES / 2);
      const birth = dates[offset + 10],
        death = dates[offset + 11];
      if (
        events &&
        (j === 0 ||
          birth !== dates[offset + 10 - SPLAT_BYTES / 2] ||
          death !== dates[offset + 11 - SPLAT_BYTES / 2])
      ) {
        events.add(Math.ceil(birth / 4));
        events.add(Math.ceil(death / 4));
      }
      a = Math.min(a, birth);
      b = Math.max(b, death);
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
      a: Math.ceil(a / 4),
      b: Math.ceil(b / 4),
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
}
export function drawVisible(
  groups: ReturnType<typeof partition>,
  camera: Camera,
  aspect: number,
  { earliest, latest }: { earliest: number; latest: number },
  submit: (first: number, count: number) => void,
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
  let from = -1,
    to = 0;
  for (const group of groups) {
    const dx = group.x - x,
      dy = group.y - (1.8 - 0.003 * z),
      dz = group.z - z;
    const forward = s * dx + c * dz,
      depth = v * forward + u * dy;
    // Allow for 11 m horizontal and 28 m vertical drift while an event is in flight.
    const r = group.r + (earliest !== latest ? 31 : 0);
    if (
      latest < group.a ||
      earliest >= group.b ||
      depth + r < 0.1 ||
      Math.abs(c * dx - s * dz) > depth * kx + r * ax ||
      Math.abs(v * dy - u * forward) > depth * ky + r * ay
    ) {
      if (from >= 0) submit(from, to - from);
      from = -1;
    } else {
      if (from < 0) from = group.i;
      to = group.end;
    }
  }
  if (from >= 0) submit(from, to - from);
}
