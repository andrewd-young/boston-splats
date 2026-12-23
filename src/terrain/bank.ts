import { Color } from "three";
import { grade, xyz, random, type Point } from "../generation/geography.ts";
import { finish, type Batch } from "../render/geometry.ts";

type Detail = (x: number, z: number, draw: (b: Batch) => void) => void;
const dry = new Color(0x83705a),
  wet = new Color(0x36352b);
const stone = [0x766f63, 0x61574e, 0x858079, 0x544e45, 0x988770, 0x5a5854].map((c) => new Color(c));

// Clip rings have water on their left, including around islands. Keep the
// surveyed edge at grade and extend a continuous apron down into the river.
export function bank(batch: Batch, ring: Point[], level: number, detail: Detail) {
  const nodes: Point[] = [];
  for (let i = 1; i < ring.length; i++) {
    const [x, z] = ring[i - 1],
      dx = ring[i][0] - x,
      dz = ring[i][1] - z;
    const n = Math.ceil(Math.hypot(dx, dz) / 1.16);
    for (let j = 0; j < n; j++) nodes.push([x + (dx * j) / n, z + (dz * j) / n]);
  }
  const sections = nodes.map(([x, z], i) => {
    const a = nodes[(i + nodes.length - 1) % nodes.length],
      b = nodes[(i + 1) % nodes.length];
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      len = Math.hypot(dx, dz) || 1;
    const reach =
      (0.82 +
        0.35 * Math.sin(x * 0.29 + z * 0.39) +
        0.17 * Math.cos(z * 0.98 - x * 0.56) +
        random("bank:" + x + "," + z)() * 0.38) *
      (0.76 + grade(x, z) - level);
    return {
      x,
      z,
      dx: (-dz / len) * reach,
      dz: (dx / len) * reach,
      drop: grade(x, z) - level + 0.15,
    };
  });
  for (const [i, a] of sections.entries()) {
    const b = sections[(i + 1) % sections.length];
    function point(t: number, d: number, h: number) {
      const x = a.x + (b.x - a.x) * t,
        z = a.z + (b.z - a.z) * t;
      return xyz(
        x + d * (a.dx + (b.dx - a.dx) * t),
        h - d * (a.drop + (b.drop - a.drop) * t),
        z + d * (a.dz + (b.dz - a.dz) * t),
      );
    }
    // A continuous wetness gradient follows the sloping apron.
    const base = batch.positions.length / 3;
    batch.vertex(point(0, 0, 0), dry, 0, 0, finish.granite);
    batch.vertex(point(1, 0, 0), dry, 0, 0, finish.granite);
    batch.vertex(point(1, 1, 0), wet, 0, 0, finish.granite);
    batch.vertex(point(0, 1, 0), wet, 0, 0, finish.granite);
    batch.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    detail(a.x, a.z, (batch) => {
      const rand = random("riprap:" + a.x + "," + a.z);
      const n = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) * 7);
      for (let j = 0; j < n; j++) {
        const t = (j + rand()) / n;
        const d = j % 3 === 0 ? rand() * 0.22 : rand() * 0.82 + 0.13;
        const [x, y, z] = point(t, d, 0);
        const size = 0.105 + 0.41 * rand() ** 1.5;
        const rise = size * (0.32 + rand() * 0.54);
        const color = stone[Math.floor(rand() * stone.length)];
        const base = batch.positions.length / 3;
        batch.vertex([x, y + rise, z], color, 0, 0, finish.granite);
        const angle = rand() * Math.PI;
        for (let k = 0; k < 7; k++) {
          const u = angle + (k * 2 * Math.PI) / 7;
          const r = size * (0.74 + rand() * 0.52);
          const dx = Math.sin(u) * r,
            dz = Math.cos(u) * r * 0.85;
          batch.vertex(
            [x + dx * 0.69, y + rise * (0.48 + rand() * 0.48), z + dz * 0.69],
            color,
            0,
            0,
            finish.granite,
          );
          batch.vertex([x + dx, y - size * 0.83, z + dz], color, 0, 0, finish.granite);
          const l = base + 1 + k * 2,
            rgt = base + 1 + ((k + 1) % 7) * 2;
          batch.indices.push(base, l, rgt, l, l + 1, rgt, rgt, l + 1, rgt + 1);
        }
      }
    });
  }
}
