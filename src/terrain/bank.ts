import { noise } from "./relief.ts";
import { Color } from "three";
import { grade, xyz, random, type Site, type Point } from "../generation/geography.ts";
import { finish, type Batch } from "../render/geometry.ts";

type Detail = (x: number, z: number, draw: (b: Batch) => void) => void;
const dry = new Color(0x806d56),
  moss = new Color(0x515733),
  wet = new Color(0x353127);
const stone = [0x766f63, 0x61574e, 0x858079, 0x544e45, 0x988770, 0x5a5854].map((c) => new Color(c));

// Clip rings have water on their left, including around islands. Keep the
// surveyed edge at grade and extend a continuous apron down into the river.
export function bank(
  batch: Batch,
  ring: Point[],
  level: number,
  detail: Detail,
  density: (x: number, z: number) => number,
  fringe: Site[],
  reserved: (x: number, z: number) => boolean = () => false,
) {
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
        0.38 * noise(x * 0.77, z * 0.77)) *
      (0.76 + grade(x, z) - level);
    return {
      x,
      z,
      dx: (-dz / len) * reach,
      dz: (dx / len) * reach,
      drop: grade(x, z) - level + 0.15,
      growth: noise(x * 0.18, z * 0.18),
      lip: 0.38 + 0.33 * noise(x * 1.4, z * 1.4),
    };
  });
  const tint = new Color();
  const first = batch.positions.length / 3;
  for (const [i, a] of sections.entries()) {
    const b = sections[(i + 1) % sections.length];
    function point(t: number, d: number) {
      const lip = a.lip + (b.lip - a.lip) * t;
      const h = -0.075 * Math.min(d / lip, (1 - d) / (1 - lip));
      const x = a.x + (b.x - a.x) * t,
        z = a.z + (b.z - a.z) * t;
      return xyz(
        x + d * (a.dx + (b.dx - a.dx) * t),
        h - d * (a.drop + (b.drop - a.drop) * t),
        z + d * (a.dz + (b.dz - a.dz) * t),
      );
    }
    // A broken shelf between the surveyed crest and the submerged toe.
    // Share section heights and moss patches even across detail tile seams.
    // Index both neighbouring spans into one profile for continuous shading.
    const base = first + i * 3;
    const next = first + ((i + 1) % sections.length) * 3;
    batch.vertex(point(0, 0), dry, 0, 0, finish.granite);
    batch.vertex(
      point(0, a.lip),
      tint.copy(dry).lerp(moss, a.growth).multiplyScalar(0.76),
      0,
      0,
      finish.granite,
    );
    batch.vertex(point(0, 1), wet, 0, 0, finish.granite);
    for (let k = 0; k < 2; k++)
      batch.indices.push(base + k, next + k, next + k + 1, base + k, next + k + 1, base + k + 1);
    // Let planted ground spill over the lip in drifts, leaving hard quays
    // and exposed reaches open. Use the same slope as the stones.
    if (a.growth > 0.55 && density(a.x - a.dx * 0.48, a.z - a.dz * 0.48) > 0.04) {
      const scatter = random("fringe:" + a.x + "," + a.z);
      const count = a.growth > 0.74 ? 4 : 2;
      for (let j = 0; j < count; j++) {
        const [x, y, z] = point((j + scatter()) / count, 0.31 + 0.47 * scatter());
        if (y < level - 0.1 || reserved(x, -z)) continue;
        fringe.push({
          kind: scatter() < 0.42 ? "reeds" : "sedge",
          x,
          z: -z,
          level: y - grade(x, -z) - 0.04,
          angle: scatter() * Math.PI * 2,
          radius: 1.04 + 0.77 * scatter(),
        });
      }
    }
    detail(a.x, a.z, (batch) => {
      const rand = random("riprap:" + a.x + "," + a.z);
      const n = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) * (6 + 5 * a.growth));
      const rock = new Color(),
        foot = new Color();
      for (let j = 0; j < n; j++) {
        const t = (j + rand()) / n;
        const d = j % 4 === 0 ? 0.72 + 0.24 * rand() : rand() * 0.82;
        const [x, y, z] = point(t, d);
        if (reserved(x, -z)) continue;
        const size = 0.09 + (0.42 + 0.18 * a.growth) * rand() ** 1.38;
        const rise = size * (0.19 + rand() * 0.36);
        const color = rock
          .copy(stone[Math.floor(rand() * stone.length)])
          .lerp(moss, a.growth ** 3 * 0.72);
        color.multiplyScalar(0.51 + 0.49 * Math.min(1, Math.max(0, (y + rise - level) * 4)));
        const base = batch.positions.length / 3;
        batch.vertex([x, y + rise, z], color, 0, 0, finish.granite);
        const angle = rand() * Math.PI;
        foot.copy(color).multiplyScalar(0.49);
        for (let k = 0; k < 7; k++) {
          const u = angle + (k * 2 * Math.PI) / 7;
          const r = size * (0.76 + rand() * 0.48);
          const dx = Math.sin(u) * r,
            dz = Math.cos(u) * r * 0.85;
          batch.vertex(
            [x + dx * 0.69, y + rise * (0.48 + rand() * 0.48), z + dz * 0.69],
            color,
            0,
            0,
            finish.granite,
          );
          batch.vertex([x + dx, y - size * 0.62, z + dz], foot, 0, 0, finish.granite);
          const l = base + 1 + k * 2,
            rgt = base + 1 + ((k + 1) % 7) * 2;
          batch.indices.push(base, l, rgt, l, l + 1, rgt, rgt, l + 1, rgt + 1);
        }
      }
    });
  }
}
