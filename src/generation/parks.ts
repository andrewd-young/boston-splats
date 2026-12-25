import type { MultiPolygon } from "polygon-clipping";
import { contains, grade, random, type Site } from "./geography.ts";

export type Check = (x: number, z: number) => boolean;

// The bench faces (cos(angle), -sin(angle)) in map space. Check its pad,
// a usable approach across the seat width and an open view beyond it.
export function fitsEdge(
  x: number,
  z: number,
  angle: number,
  onLawn: Check,
  clear: Check,
  access: Check,
) {
  const datum = grade(x, z);
  const c = Math.cos(angle),
    s = Math.sin(angle);
  for (const u of [-1.25, 0, 1.25]) {
    for (const v of [-0.82, 0, 0.82]) {
      const a = x + u * s + v * c,
        b = z + u * c - v * s;
      if (!onLawn(a, b) || !clear(a, b) || Math.abs(grade(a, b) - datum) > 0.095) return false;
    }
    for (const v of [1.55, 2.25]) {
      if (!access(x + u * 0.7 * s + v * c, z + u * 0.7 * c - v * s)) return false;
    }
    for (let v = 2.5; v <= 9; v += 0.75)
      if (!clear(x + u * s + v * c, z + u * c - v * s)) return false;
  }
  return true;
}

// Walk the clipped perimeter by arc length, including holes. The right
// normal points out of the turf for both windings from polygon-clipping.
export function populateParks(
  lawns: MultiPolygon,
  sites: Site[],
  clear: (x: number, z: number) => boolean,
  access: Check,
  publicParks: MultiPolygon,
  allowTree: Check = () => true,
  infill: MultiPolygon = [],
  available: Check = () => false,
  measured: Check = () => false,
) {
  const key = (x: number, z: number) => Math.floor(x / 16) + "," + Math.floor(z / 16);
  const cells = new Map<string, Site[]>();
  function index(site: Site) {
    const k = key(site.x, site.z);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k)!.push(site);
  }
  sites.forEach(index);
  function room(x: number, z: number, tree: boolean) {
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        for (const s of cells.get(key(x + a * 16, z + b * 16)) ?? []) {
          const gap =
            s.kind === "tree"
              ? tree
                ? 7.8
                : 2.7
              : !tree && (s.kind === "bench" || s.kind === "planter")
                ? 12
                : 2.2;
          if ((s.x - x) ** 2 + (s.z - z) ** 2 < gap * gap) return false;
        }
      }
    return true;
  }
  function place(site: Site) {
    sites.push(site);
    index(site);
  }
  for (const polygon of lawns) {
    const shape = [polygon],
      ring = polygon[0];
    const onLawn = (x: number, z: number) => contains(shape, x, z);
    const xs = ring.map((p) => p[0]),
      zs = ring.map((p) => p[1]);
    const step = 8.5,
      right = Math.max(...xs),
      top = Math.max(...zs);
    // World-anchored candidates keep unrelated parks independent of input order.
    for (let i = Math.floor(Math.min(...xs) / step); i * step < right; i++)
      for (let j = Math.floor(Math.min(...zs) / step); j * step < top; j++) {
        const rand = random("lawn tree:" + i + "," + j);
        const x = (i + 0.13 + 0.74 * rand()) * step,
          z = (j + 0.13 + 0.74 * rand()) * step;
        if (
          !contains(shape, x, z) ||
          !clear(x, z) ||
          !allowTree(x, z) ||
          measured(x, z) ||
          !room(x, z, true)
        )
          continue;
        if (
          ![-1.15, 1.15].every((u) =>
            [-1.15, 1.15].every((v) => contains(shape, x + u, z + v) && clear(x + u, z + v)),
          )
        )
          continue;
        place({ kind: "tree", x, z, radius: 2.15 + rand() * 1.55 });
      }
    for (const boundary of polygon) {
      let next = 5;
      for (let i = 1; i < boundary.length; i++) {
        const [a, b] = boundary[i - 1],
          [c, d] = boundary[i],
          length = Math.hypot(c - a, d - b);
        const dx = (c - a) / length,
          dz = (d - b) / length;
        for (; next < length; next += 16) {
          const x = a + dx * next - dz * 1.05,
            z = b + dz * next + dx * 1.05;
          const angle = Math.atan2(dx, dz);
          if (
            !contains(publicParks, x, z) ||
            !room(x, z, false) ||
            !fitsEdge(x, z, angle, onLawn, clear, access)
          )
            continue;
          const kind =
            random("seat:" + Math.round(x) + "," + Math.round(z))() < 0.32 ? "planter" : "bench";
          place({ kind, x, z, angle, radius: 0 });
          if (kind === "bench" && random("bin:" + x + "," + z)() < 0.45) {
            const a = x + dx * 1.96,
              b = z + dz * 1.96;
            if (
              fitsEdge(a, b, angle, onLawn, clear, access) &&
              sites.every(
                (s) =>
                  Math.hypot(a - s.x, b - s.z) >
                  (s.kind === "bin" ? 42 : s.kind === "tree" ? 2.2 : 1.6),
              )
            )
              place({ kind: "bin", x: a, z: b, angle, radius: 0 });
          }
        }
        next -= length;
      }
    }
  }

  const openPad = (x: number, z: number, eligible: Check) =>
    [-3, 0, 3].every((a) => [-3, 0, 3].every((b) => eligible(x + a, z + b)));
  function underplant(x: number, z: number, rand: () => number, eligible: Check) {
    const angle = rand() * 6.28;
    for (let k = 0; k < 4; k++) {
      const a = angle + k * 0.39,
        r = 2.3 + rand() * 0.76;
      const u = x + Math.cos(a) * r,
        v = z + Math.sin(a) * r;
      if (eligible(u, v))
        place({
          kind: k === 2 ? "tuft" : "shrub",
          x: u,
          z: v,
          radius: 0.85 + rand() * 0.56,
          angle: a,
        });
    }
  }
  const grown = sites.filter((s) => s.kind === "tree" && s.crown);

  // Sparse groups on ordinary open ground outside mapped parks. Sample
  // the complete planting pad, keeping service aisles and narrow yards clear.
  for (const polygon of infill) {
    const xs = polygon[0].map((p) => p[0]),
      zs = polygon[0].map((p) => p[1]);
    const step = 14,
      right = Math.max(...xs),
      top = Math.max(...zs);
    const eligible = (x: number, z: number) =>
      available(x, z) && allowTree(x, z) && clear(x, z) && contains([polygon], x, z);
    const first = Math.floor(Math.min(...zs) / step);
    for (let i = Math.floor(Math.min(...xs) / step); i * step < right; i++)
      for (let j = first; j * step < top; j++) {
        const rand = random("grounds:" + i + "," + j);
        const x = (i + 0.12 + 0.76 * rand()) * step,
          z = (j + 0.12 + 0.76 * rand()) * step;
        if (!eligible(x, z) || measured(x, z) || !room(x, z, true)) continue;
        if (!openPad(x, z, eligible)) continue;
        place({ kind: "tree", x, z, radius: 2.3 + rand() * 1.65 });
        if (rand() >= 0.52) underplant(x, z, rand, eligible);
      }
    // A measured tree gathers the same planting where open ground surrounds it.
    for (const { x, z, crown } of grown) {
      if (!crown || crown.crowded || !eligible(x, z)) continue;
      const rand = random("underplanting:" + x + "," + z);
      if (rand() < 0.52 || !openPad(x, z, eligible)) continue;
      underplant(x, z, rand, eligible);
    }
  }
}
