import type { District } from "../generation/district.ts";
import { bodyRadius } from "../generation/contacts.ts";

// Walls, fences and stair cheeks use the same clearance at spawn and in motion.
export function hasClearance(map: Pick<District, "floor">, x: number, z: number, y: number) {
  return (
    map.floor(x + bodyRadius, z, y) !== undefined &&
    map.floor(x - bodyRadius, z, y) !== undefined &&
    map.floor(x, z + bodyRadius, y) !== undefined &&
    map.floor(x, z - bodyRadius, y) !== undefined
  );
}

// Speed in meters per second and bob in radians per meter, outdoors then indoors.
const gait = {
  walk: { speed: [4, 1.4], stride: [4, 8.5] },
  run: { speed: [8, 3], stride: [3, 6] },
};

export function motion(
  map: Pick<District, "floor" | "contact"> & Partial<Pick<District, "indoors">>,
) {
  const body = { x: 0, z: 0, level: 0, eye: 0, bob: 0, footfall: 0 },
    target = { x: 0, z: 0 };
  let vx = 0,
    vz = 0,
    phase = 0,
    // Zero outdoors and one indoors, eased across the threshold.
    room = 0;
  function stop() {
    vx = vz = phase = body.bob = body.footfall = 0;
  }
  function arrive(x: number, z: number, y: number) {
    stop();
    body.x = x;
    body.z = z;
    body.level = body.eye = y;
    room = +!!map.indoors?.(x, z, y);
  }
  function step(x: number, z: number) {
    let y = map.floor(x, z, body.level);
    if (y === undefined || Math.abs(y - body.level) >= 0.55) return false;
    target.x = x;
    target.z = z;
    // A corner needs one correction for each wall that meets there.
    for (let i = 0; map.contact(x, z, y, bodyRadius, target); i++) {
      if (i === 3) return false;
      x = target.x;
      z = target.z;
      y = map.floor(x, z, body.level);
      if (y === undefined || Math.abs(y - body.level) >= 0.55) return false;
    }
    if (!hasClearance(map, x, z, y)) return false;
    body.x = x;
    body.z = z;
    body.level = y;
    return true;
  }
  function advance(dt: number, x: number, z: number, running: boolean) {
    room += (+!!map.indoors?.(body.x, body.z, body.level) - room) * (1 - Math.exp(-dt * 6));
    const {
      speed: [a, b],
      stride,
    } = running ? gait.run : gait.walk;
    const speed = (a + (b - a) * room) / Math.max(1, Math.hypot(x, z));
    const tx = x * speed,
      tz = z * speed;
    // Integrate exponential acceleration over the frame, including braking.
    const rate = x || z ? 12 : 21,
      blend = 1 - Math.exp(-dt * rate);
    const dx = tx * dt + ((vx - tx) * blend) / rate,
      dz = tz * dt + ((vz - tz) * blend) / rate;
    vx += (tx - vx) * blend;
    vz += (tz - vz) * blend;
    if (Math.hypot(vx, vz) < 0.01) vx = vz = 0;
    const n = Math.ceil(Math.hypot(dx, dz) / 0.12);
    const startX = body.x,
      startZ = body.z;
    for (let i = 0; i < n; i++) {
      if (!step(body.x + dx / n, body.z + dz / n) && dx && dz) {
        step(body.x + dx / n, body.z);
        step(body.x, body.z + dz / n);
      }
    }
    const distance = Math.hypot(body.x - startX, body.z - startZ);
    // Count only travel accepted by collision checks. A full bob cycle
    // lands one foot, even when visual bob is disabled for reduced motion.
    const cycle = Math.floor(phase / (2 * Math.PI));
    phase += distance * (stride[0] + (stride[1] - stride[0]) * room);
    body.footfall = 0;
    if (phase >= (cycle + 1) * 2 * Math.PI)
      body.footfall = (cycle % 2 ? 1 : -1) * (running ? 1 : 0.5);
    const amplitude = Math.min(0.006, (0.0012 * distance) / Math.max(dt, 0.001));
    body.bob += (Math.sin(phase) * amplitude - body.bob) * (1 - Math.exp(-dt * 24));
    body.eye += (body.level - body.eye) * (1 - Math.exp(-dt * 17));
  }
  return { body, stop, arrive, advance };
}
