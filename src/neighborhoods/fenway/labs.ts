import { corridor } from "../../streets/corridor.ts";
import survey from "../../../data/fenway/science-grade.json" with { type: "json" };
import { finish, frame, type Batch } from "../../render/geometry.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import { xyz, type Point } from "../../generation/geography.ts";

const steel = 0xaab6bb,
  charcoal = 0x35414a;
function normal(a: Point, b: Point): Point {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    len = Math.hypot(dx, dz);
  return [dz / len, -dx / len];
}

// Shared corner offsets close the horizontal blades at each bend.
function envelope(batch: Batch, ring: Point[], height: number, bronze: boolean) {
  const normals = ring.map((p, i) => normal(p, ring[(i + 1) % ring.length]));
  const offsets = normals.map(([x, z], i): Point => {
    const [u, v] = normals[(i + ring.length - 1) % ring.length];
    const scale = 1 / Math.max(0.65, 1 + x * u + z * v);
    return [(x + u) * scale, (z + v) * scale];
  });
  const floors = bronze ? 6 : 8;
  const roof = height - (bronze ? 0 : 6);
  const pitch = roof / floors;
  const [x, z] = bronze ? survey.isec : survey.exp;
  let run = 0;
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length,
      a = ring[i],
      b = ring[j];
    const { face, box, room, length, at } = frame(batch, a, b);
    // Project the mapped entrance onto the simplified building perimeter.
    const door = ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / length;
    const upper =
      door > 1 &&
      door < length - 1 &&
      Math.abs((x - a[0]) * normals[i][0] + (z - a[1]) * normals[i][1]) < 0.45;
    const facingPlaza = bronze && a[1] < -1272 && a[0] < 953;
    const lobby = upper || facingPlaza ? survey.rise + 3.5 : pitch;
    const point = (k: number, y: number, d: number): [number, number, number] =>
      xyz(ring[k][0] + offsets[k][0] * d, y, ring[k][1] + offsets[k][1] * d);
    const ribbon = (y: number, h: number, depth: number, color: number, endHeight = h) => {
      batch.quad(
        point(i, y, depth),
        point(j, y, depth),
        point(j, y + endHeight, depth),
        point(i, y + h, depth),
        color,
        finish.metal,
      );
      batch.quad(
        point(i, y, 0),
        point(j, y, 0),
        point(j, y, depth),
        point(i, y, depth),
        charcoal,
        finish.metal,
      );
      batch.quad(
        point(i, y + h, depth),
        point(j, y + endHeight, depth),
        point(j, y + endHeight, 0),
        point(i, y + h, 0),
        color,
        finish.metal,
      );
    };
    // The service spine faces the garage. The curved laboratory faces the plaza.
    const spine = bronze && (a[1] + b[1]) * 0.5 > -1244;
    batch.quad(
      at(0, -0.12, 0),
      at(length, -0.12, 0),
      at(length, roof, 0),
      at(0, roof, 0),
      0x375a70,
      finish.curtain,
      run,
      length,
    );
    if (spine) {
      face(0, length, pitch * 2, height + 0.025, 0.08, 0x707f8b, finish.metal);
      for (let x = 0.9; x < length; x += 1.4)
        face(x, x + 0.025, pitch * 2, height, 0.102, 0x434e55, finish.metal);
      face(0, length, pitch * 2 + 0.2, pitch * 4 - 0.16, 0.11, 0x485663, finish.glass);
      for (let y = 2 * pitch; y < height - 0.2; y += pitch)
        face(0, length, y, y + 0.085, 0.115, steel, finish.metal);
    } else if (bronze) {
      for (let k = 1; k < floors; k++)
        if (k * pitch >= lobby) ribbon(k * pitch, 0.44, 0.56, charcoal);
      // Fold the fins out at mid-height and lift the skirt over the entrance.
      const n = Math.ceil(length / 0.39);
      for (let k = 0; k < n; k++) {
        const u = (length * (k + 0.5)) / n;
        const wave = Math.sin((run + u) * 0.076);
        const hem = Math.max(lobby, pitch * (1 + 0.67 * Math.max(0, wave)));
        const middle = height * 0.56;
        const d = 0.79 + 0.37 * wave;
        const copper = wave > 0.1 ? 0x8e7555 : 0x69543f;
        for (const [y, h, s, t] of [
          [hem, middle, 0.52, d],
          [middle, height, d, 0.52],
        ]) {
          batch.quad(
            at(u, y, 0.18),
            at(u + 0.13, y, s),
            at(u + 0.13, h, t),
            at(u, h, 0.18),
            copper,
            finish.metal,
          );
          batch.quad(
            at(u + 0.13, y, s),
            at(u + 0.192, y, s),
            at(u + 0.192, h, t),
            at(u + 0.13, h, t),
            0xb59a74,
            finish.metal,
          );
        }
      }
    } else {
      for (let k = 0; k < 7 * 8; k++) {
        const y = pitch * (1 + k / 8);
        if (y < lobby) continue;
        const swell = (u: number) => 0.5 + 0.5 * Math.cos(u * 0.115 + y * 0.23 + (k * Math.PI) / 4);
        const l = 0.035 + 0.24 * swell(run),
          r = 0.035 + 0.24 * swell(run + length);
        ribbon(y, l, 0.48, 0xd0d5d4, r);
      }
    }
    ribbon(roof - 0.14, 0.18, 0.59, steel);
    // Recessed lobby glazing, paired lights and a shadow line below the first slab.
    const bays = Math.max(1, Math.round(length / 2.4));
    for (let k = 0; k < bays; k++) {
      const l = (length * k) / bays,
        r = (length * (k + 1)) / bays;
      room(l, r, 0.14, lobby - 0.24, 0.026, 0x466675, Math.floor(run) + k);
      face(l, l + 0.067, 0, lobby, 0.086, charcoal, finish.metal);
    }
    for (const y of [0.055, 2.8, lobby - 0.24])
      face(0, length, y, y + 0.088, 0.086, charcoal, finish.metal);
    ribbon(lobby - 0.18, 0.17, 0.32, charcoal);
    if (
      !upper &&
      length > 7 &&
      (bronze
        ? normals[i][0] > 0.8 && a[1] < -1255
        : normals[i][0] > 0.85 || (normals[i][1] > 0.8 && length > 13))
    ) {
      const m = length / 2;
      box(m - 3, m + 3, 3.36, 3.61, -0.1, 2.65, charcoal, finish.metal);
      for (const x of [m - 1.6, m, m + 1.6])
        box(x - 0.05, x + 0.05, 0, 2.8, 0.04, 0.19, steel, finish.metal);
      face(m - 1.65, m + 1.65, 2.72, 2.81, 0.2, steel, finish.metal);
      face(m - 2, m + 2, 3.19, 3.26, 0.15, 0xffe5ad, finish.illuminated);
    }
    if (upper && bronze) {
      const y = survey.rise;
      const w = Math.min(1.55, door - 0.12, length - door - 0.12);
      face(door - w, door + w, y, y + 2.95, 0.69, 0x284756, finish.window);
      for (const t of [-w, 0, w])
        box(door + t - 0.045, door + t + 0.045, y, y + 2.97, 0.69, 0.79, charcoal, finish.metal);
      for (const t of [-0.15, 0.15])
        box(
          door + t - 0.018,
          door + t + 0.018,
          y + 0.78,
          y + 1.55,
          0.79,
          0.86,
          steel,
          finish.metal,
        );
      box(door - w, door + w, y + 2.82, y + 2.97, 0.69, 0.79, charcoal, finish.metal);
      box(door - w - 0.24, door + w + 0.24, y + 3.12, y + 3.29, 0, 1.75, charcoal, finish.metal);
      face(door - w, door + w, y + 3.14, y + 3.18, 1.76, 0xffe3b1, finish.illuminated);
    }
    run += length;
  }
  batch.cap([ring], roof, 0xdddeda, finish.concrete);
}
// The EXP doors turn toward the bridge under a rounded projecting canopy.
const entrance = corridor({ start: survey.exp as Point, end: [961.32, -1316.91], crossings: [] });
const vestibuleStart = -3.8,
  vestibuleEnd = 0.38,
  vestibuleWidth = 3.65;
function vestibule(b: Batch) {
  const { point: p } = entrance;
  const f = frame(b, p(0, 0), p(1, 0));
  const y = survey.rise,
    l = vestibuleStart,
    r = vestibuleEnd,
    w = vestibuleWidth;
  f.face(l, r, y, y + 3.2, w, 0x395464, finish.window);
  for (const u of [l, l / 2, r])
    f.box(u - 0.045, u + 0.045, y, y + 3.2, w - 0.055, w + 0.055, charcoal, finish.metal);
  for (const end of [r, l]) {
    const door = frame(b, p(end, 0), p(end, w));
    door.face(0, w, y, y + 3.22, 0, 0x213345, finish.window);
    for (const t of [0.08, 0.55, w / 2, w - 0.55, w - 0.08])
      door.box(t - 0.04, t + 0.04, y, y + 3.22, -0.045, 0.045, charcoal, finish.metal);
    door.box(0, w, y + 2.57, y + 2.65, -0.06, 0.06, charcoal, finish.metal);
    for (const t of [w / 2 - 0.12, w / 2 + 0.12])
      door.box(t - 0.023, t + 0.023, y + 0.63, y + 1.64, -0.13, 0.13, steel, finish.metal);
  }
  const canopy = [p(-10, 0), p(2, 0), p(2, 3.6)];
  for (let i = 1; i <= 16; i++) {
    const t = (i * Math.PI) / 32;
    canopy.push(p(0.4 + 1.6 * Math.cos(t), 3.6 + 1.6 * Math.sin(t)));
  }
  canopy.push(p(-4, 5.2), p(-5.3, 4.9), p(-6.6, 4.1), p(-8, 3.45), p(-10, 3.4));
  b.cap([canopy], y + 3.69, 0x738089, finish.metal);
  b.cap([canopy], y + 3.22, 0xcaba9d, finish.concrete);
  for (let i = 1; i < canopy.length; i++) {
    const edge = frame(b, canopy[i - 1], canopy[i]);
    edge.face(0, edge.length, y + 3.22, y + 3.69, 0, 0x69737b, finish.metal);
  }
  for (let u = -9.95; u < 1.8; u += 0.14)
    f.box(
      u,
      u + 0.045,
      y + 3.18,
      y + 3.22,
      0,
      u < -6.5 ? 3.32 : u < -5 ? 4 : 4.15,
      0xa69274,
      finish.metal,
    );
}

function plantRoom(b: Batch, ring: Point[], y: number, h: number) {
  b.cap([ring], h, 0xe7e7df, finish.concrete);
  ring.forEach((p, i) => {
    const { length, face, box } = frame(b, p, ring[(i + 1) % ring.length]);
    face(0, length, y, h, 0, 0x87929a, finish.metal);
    box(0, length, h - 0.14, h, 0, 0.12, steel, finish.metal);
    for (let x = 1.25; x < length; x += 1.25)
      face(x - 0.025, x + 0.025, y, h, 0.018, charcoal, finish.metal);
  });
}

export const labs: Landmark[] = [
  {
    id: "isec",
    name: "Interdisciplinary Science and Engineering Complex",
    support(x, z) {
      if (Math.hypot(x - survey.isec[0], z - survey.isec[1]) < 0.94) return null;
    },
    anchor: [955, -1254],
    replace: ["NW604056696"],
    sites: [
      { kind: "border", x: 996, z: -1254, angle: 1.22, radius: 3 },
      { kind: "planter", x: 1000, z: -1251, radius: 0 },
    ],
    asset(b, { lots }) {
      envelope(b, lots[0].ring, 30, true);
      plantRoom(
        b,
        [
          [919, -1252],
          [929, -1266],
          [966, -1244.5],
          [995, -1236],
          [989, -1218],
          [955, -1233],
        ],
        30,
        36,
      );
      for (const [cx, cz, r] of [
        [949, -1259.5, 3.3],
        [961, -1255, 4.7],
        [972, -1247.8, 3.7],
      ]) {
        const ring: Point[] = Array.from({ length: 24 }, (_, i) => [
          cx + r * Math.cos((i * Math.PI) / 12),
          cz + r * 0.71 * Math.sin((i * Math.PI) / 12),
        ]);
        plantRoom(b, ring, 30, 32);
        b.cap([ring], 32.06, 0x538087, finish.glass);
      }
    },
  },
  {
    id: "exp",
    name: "EXP",
    support(x, z) {
      const u = entrance.along(x, z),
        d = entrance.across(x, z);
      if (u > vestibuleStart && u < vestibuleEnd && d >= -0.25 && d < vestibuleWidth) return null;
    },
    anchor: [1001, -1332],
    replace: ["NW997766227"],
    sites: [
      { kind: "border", x: 1009, z: -1289, angle: 0.22, radius: 4 },
      { kind: "bench", x: 1008, z: -1287, angle: -1.35, radius: 0 },
      { kind: "planter", x: 1014, z: -1287, radius: 0 },
    ],
    asset(b, { lots }) {
      envelope(b, lots[0].ring, lots[0].top, false);
      vestibule(b);
      const y = lots[0].top - 6;
      // The upper roof wraps a lower one, which curves around the open terrace.
      plantRoom(
        b,
        [
          [962.5, -1319.5],
          [976, -1343],
          [997, -1366],
          [1020, -1361.5],
          [1040, -1356.5],
          [1036.5, -1342],
          [1029.5, -1340],
          [1006.5, -1336],
          [994, -1325],
          [998, -1316],
          [1008, -1310],
          [1003, -1297.5],
          [997, -1301],
        ],
        y,
        y + 6,
      );
      plantRoom(
        b,
        [
          [1029.5, -1340],
          [1027.5, -1329],
          [1023, -1324],
          [1014, -1323],
          [1009.5, -1318.5],
          [1008, -1310],
          [998, -1316],
          [994, -1325],
          [1006.5, -1336],
        ],
        y,
        y + 3.2,
      );
      const terrace = frame(b, [1028, -1326], [1019, -1299]);
      terrace.face(0, terrace.length, y, y + 1.3, 0, 0x839c99, finish.glass);
      for (let x = 1; x < terrace.length - 3; x += 5)
        terrace.box(x, x + 3.4, y, y + 0.67, -3, -1, 0x627639, finish.grass);
    },
  },
];
