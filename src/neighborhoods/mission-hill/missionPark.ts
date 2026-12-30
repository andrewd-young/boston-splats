import landmarks from "../../../data/mission-hill/landmarks.json" with { type: "json" };
import { grade, seed, type Point } from "../../generation/geography.ts";
import type { FrontageBuilder, Landmark } from "../../generation/neighborhood.ts";
import { finish, frame } from "../../render/geometry.ts";
import { panelUV } from "../../render/signs.ts";

const site = landmarks.missionPark;
const [ox, oz] = site.origin,
  [dx, dz] = site.axis;
// Distances west along Huntington and north into the grounds.
function point([u, v]: number[]): Point {
  return [ox + dx * u + dz * v, oz + dz * u - dx * v];
}
const floors = new Map<string, number>();
for (const { building, sections, floors: levels } of Object.values(site.towers))
  sections.forEach((id, i) => floors.set(i ? building + "-" + id : building, levels[i]));
export const towerIds = [...floors.keys()];
const brick = 0xb57561,
  limestone = 0xc8beaa,
  steel = 0x302f31;

export const towerFrontage: FrontageBuilder = (batch, w, near) => {
  const { a, b, base, top, datum } = w;
  const { face, box, room, length } = frame(batch, a, b, true, datum);
  const low = base || Math.min(grade(...a), grade(...b)) - (datum ?? 0) - 0.58;
  const count = floors.get(w.id)!;
  const rise = top / count;
  const n = seed(w.id + a.join());
  const x = (a[0] + b[0]) / 2 - ox,
    z = (a[1] + b[1]) / 2 - oz;
  const along = x * dx + z * dz,
    depth = x * dz - z * dx;
  const facesStreet = (b[0] - a[0]) * dx + (b[1] - a[1]) * dz < -length * 0.8;
  const nearTarget = ([u, v]: number[]) =>
    facesStreet && Math.abs(along - u) < length / 2 && Math.abs(depth - v) < 1;
  const core = nearTarget(site.concreteCore);
  const side = Math.abs((b[0] - a[0]) * dx + (b[1] - a[1]) * dz) < length * 0.35;
  const blank =
    length < 2.6 ||
    (side &&
      site.blankReturns.some(
        ([u, v]) => Math.abs(along - u) < 1 && Math.abs(depth - v) < length / 2,
      ));
  face(0, length, low, top, 0, brick, finish.redBrick);
  box(0, length, top - 0.18, top + 0.04, -0.05, 0.12, steel, finish.metal);
  if (blank) {
    if (length > 5) face(0.22, length - 0.22, low, top - 0.18, 0.02, limestone, finish.concrete);
    return;
  }
  const bays = Math.max(1, Math.round(length / 3.7)),
    pitch = length / bays;
  const lobby = !base && site.entrances.some(nearTarget);
  for (let j = 0; j < count; j++) {
    const y = rise * j;
    if (y < base - 0.12) continue;
    const sill = y + 0.58,
      head = y + rise - 0.43;
    const lintel = y + rise - 0.37;
    if (near) box(0, length, lintel, lintel + 0.31, 0, 0.105, limestone, finish.concrete);
    else face(0, length, lintel, lintel + 0.31, 0.045, limestone, finish.concrete);
    if (lobby && !j) {
      for (let k = 0; k < 5; k++) {
        const l = (k * length) / 5,
          r = ((k + 1) * length) / 5;
        room(l, r, 0.04, lintel, 0.05, 0x596462, n + k, "lit");
        box(l, l + 0.08, 0.02, lintel, 0.04, 0.14, steel, finish.metal);
      }
      box(0, length, lintel - 0.08, lintel + 0.25, 0.02, 1.72, steel, finish.metal);
      continue;
    }
    for (let i = core ? 1 : 0; i < bays; i++) {
      const mid = (i + 0.5) * pitch;
      const wide = i % 2 === 0;
      const half = pitch * (wide ? 0.355 : 0.225);
      const l = mid - half,
        r = mid + half;
      face(l - 0.08, r + 0.08, y + 0.16, lintel, 0.025, steel, finish.metal);
      room(l, r, sill, head, 0.045, 0x778187, n + i + j * 13, "home");
      face(mid - 0.036, mid + 0.036, sill, head, 0.064, steel, finish.metal);
      if (near) {
        box(l - 0.08, r + 0.08, sill - 0.09, sill, 0.01, 0.16, steel, finish.metal);
        face(l, r, head - 0.47, head - 0.425, 0.065, steel);
        if (((n >>> (j % 23)) + i) % 4 === 0)
          box(l, l + 0.55, sill - 0.33, sill - 0.04, 0.04, 0.22, 0xc4bfb3, finish.metal);
      }
    }
  }
  if (core) box(0, pitch, low, top - 0.18, 0.09, 0.26, limestone, finish.concrete);
  for (const u of [0, length - 0.16])
    box(u, u + 0.16, low, top - 0.16, 0, 0.19, brick, finish.redBrick);
};

function strip(a: Point, b: Point, width: number) {
  const scale = width / (2 * Math.hypot(b[0] - a[0], b[1] - a[1]));
  const x = (b[1] - a[1]) * scale,
    z = (a[0] - b[0]) * scale;
  const edge = ([u, v]: Point, s: number): Point => [u + x * s, v + z * s];
  return [[edge(a, 1), edge(b, 1), edge(b, -1), edge(a, -1)]];
}

function runs(points: number[][], role: string) {
  const line = points.map(point);
  return line.slice(1).map((b, i) => {
    const a = line[i],
      x = b[0] - a[0],
      z = b[1] - a[1];
    return { role, a, b, x, z, square: x * x + z * z };
  });
}

export function missionPark(panel: number): Landmark {
  const fences = site.fences.flatMap((points) => runs(points, "fence"));
  const walls = site.walls.flatMap(({ points, role }) => runs(points, role));
  const barriers = [...walls, ...fences];
  const paths = site.paths.map(({ start, end, width }) => strip(point(start), point(end), width));
  const bounds = barriers.flatMap(({ a, b }) => [a, b]);
  const reach = Math.max(...bounds.map(([x, z]) => Math.hypot(x - ox, z - oz))) + 1;
  return {
    ...site.identity,
    anchor: point([25, 12]),
    viewDistance: 370,
    sites: site.trees.map((coords) => {
      const [x, z] = point(coords);
      return { kind: "tree", x, z, radius: 2.7, habit: "oval", trunkRadius: 0.13 };
    }),
    walkways: paths,
    inlays: paths,
    driveways: runs(site.drive, "drive").map(({ a, b }) => strip(a, b, site.driveWidth)),
    crosswalks: [site.crossing.map(point) as [Point, Point]],
    supportBounds: bounds,
    support(x, z) {
      if (Math.abs(x - ox) > reach || Math.abs(z - oz) > reach) return;
      for (const run of barriers) {
        const u = x - run.a[0],
          v = z - run.a[1];
        const t = Math.max(0, Math.min(1, (u * run.x + v * run.z) / run.square));
        if ((u - t * run.x) ** 2 + (v - t * run.z) ** 2 < 0.115) return null;
      }
    },
    asset(batch) {
      const posts = new Set<string>();
      for (const run of barriers) {
        const { a: b, b: a } = run;
        const { length, box, face } = frame(batch, a, b);
        const solid = run.role !== "fence",
          gate = run.role === "sign" || run.role === "gate";
        const h = gate ? site.gateHeight : solid ? 2.08 : 1.84;
        const count = Math.max(1, Math.round(length / site.pierSpacing));
        const step = length / count;
        box(0, length, -0.18, 0.26, -0.2, 0.2, limestone, finish.granite);
        if (solid) {
          box(0, length, 0.26, h, -0.17, 0.17, brick, finish.redBrick);
          box(0, length, h - 0.14, h + 0.02, -0.24, 0.24, limestone, finish.concrete);
          box(0, length, h - 0.63, h - 0.55, -0.18, 0.18, 0x794335, finish.brick);
          if (run.role === "sign") {
            face(0.48, length - 0.48, h - 0.79, h - 0.23, 0.205, 0xffffff, 14);
            panelUV(batch, panel);
          }
        } else {
          for (const y of [0.4, 1.55, 1.72])
            box(0, length, y, y + 0.046, -0.046, 0.046, steel, finish.metal);
          const bars = Math.round(step / 0.145);
          for (let k = 0; k < count; k++)
            for (let j = 2; j < bars - 1; j++) {
              const u = step * (k + j / bars);
              box(u - 0.014, u + 0.014, 0.26, h, -0.014, 0.014, steel, finish.metal);
            }
        }
        for (let i = 0; i <= count; i++) {
          const end = i === 0 ? a : i === count ? b : undefined;
          if (end && posts.has(end.join())) continue;
          if (end) posts.add(end.join());
          const u = i * step,
            r = gate ? 0.4 : 0.29;
          box(u - r, u + r, -0.16, h + 0.17, -r, r, brick, finish.redBrick);
          if (gate) {
            box(
              u - r - 0.03,
              u + r + 0.03,
              -0.14,
              0.46,
              -r - 0.03,
              r + 0.03,
              limestone,
              finish.granite,
            );
            box(u - 0.17, u + 0.17, 1.94, 2.2, r, r + 0.05, steel, finish.metal);
            box(u - 0.14, u + 0.14, h + 0.39, h + 0.6, -0.14, 0.14, limestone, finish.concrete);
          }
          box(
            u - r - 0.045,
            u + r + 0.045,
            h + 0.17,
            h + 0.3,
            -r - 0.045,
            r + 0.045,
            limestone,
            finish.concrete,
          );
          box(
            u - r + 0.035,
            u + r - 0.035,
            h + 0.3,
            h + 0.39,
            -r + 0.035,
            r - 0.035,
            0xe0d6c4,
            finish.concrete,
          );
        }
      }
    },
  };
}
