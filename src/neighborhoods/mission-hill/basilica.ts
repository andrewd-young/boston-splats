import { grade, type Point } from "../../generation/geography.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import { frame, finish, type Batch } from "../../render/geometry.ts";

const front: Point = [1097.8, -2468.1];
const k = Math.SQRT1_2;
const level = grade(...front);
const world = (u: number, d: number): Point => [front[0] + k * (u + d), front[1] + k * (u - d)];
const across = (x: number, z: number) => k * (x - front[0] + z - front[1]);
const depth = (x: number, z: number) => k * (x - front[0] - z + front[1]);
const stone = 0xab947b,
  ashlar = 0xb9afa2,
  trim = 0xd0c5b5,
  slate = 0x434144,
  iron = 0x363432,
  glass = 0x303940;
const landing = 1.7,
  edge = 4.2,
  tread = 0.4,
  steps = 8;
const stepTop = (i: number) => landing - i * 0.17;
type Frame = ReturnType<typeof frame>;

// A common radial profile for the voussoirs, round lights and rose tracery.
function masonry(batch: Batch, f: Frame) {
  const { at, box, face } = f;
  function arc(u: number, y: number, r: number, w: number, d: number, tint: number, full = false) {
    const n = full ? 40 : 20;
    const pt = (i: number, s: number, v: number) =>
      at(u + Math.cos((i * Math.PI) / 20) * s, y + Math.sin((i * Math.PI) / 20) * s, v);
    for (let i = 0; i < n; i++) {
      const inner = Math.max(0, r - w);
      batch.quad(
        pt(i, r, d),
        pt(i + 1, r, d),
        pt(i + 1, inner, d),
        pt(i, inner, d),
        tint,
        finish.granite,
      );
      if (inner > 0)
        for (const s of [inner, r])
          batch.quad(
            pt(i, s, d - 0.105),
            pt(i + 1, s, d - 0.105),
            pt(i + 1, s, d),
            pt(i, s, d),
            tint,
            finish.granite,
          );
    }
  }
  function arch(u: number, b: number, y: number, r: number, d: number, w: number, fill = glass) {
    if (fill) {
      face(u - r, u + r, b, y, d, fill);
      arc(u, y, r, r, d, fill);
    }
    arc(u, y, r + w, w, d + 0.1, trim);
    for (const side of [-1, 1]) {
      const x = u + side * (r + w * 0.5);
      box(x - w * 0.5, x + w * 0.5, b, y, d - 0.035, d + 0.1, ashlar, finish.granite);
      box(
        x - w * 0.75,
        x + w * 0.75,
        y - 0.12,
        y + 0.048,
        d - 0.04,
        d + 0.145,
        trim,
        finish.granite,
      );
    }
  }
  function gable(w: number, y: number, h: number, d: number) {
    const peak = at(0, y + h, d);
    batch.quad(at(-w, y, d), at(w, y, d), peak, peak, stone, finish.conglomerate);
    for (const s of [-1, 1]) {
      batch.quad(
        at(0, y + h, d + 0.09),
        at(s * w, y, d + 0.09),
        at(s * w, y + 0.25, d + 0.09),
        at(0, y + h + 0.25, d + 0.09),
        trim,
        finish.granite,
      );
      for (let i = 1; i <= 8; i++) {
        const x = (s * w * i) / 9,
          t = y + h * (1 - i / 9);
        box(x - 0.11, x + 0.11, t - 0.42, t, d, d + 0.08, trim, finish.granite);
      }
    }
  }
  return { arc, arch, gable };
}

function entrance(batch: Batch, f: Frame) {
  const { box, at } = f;
  const { arc, arch, gable } = masonry(batch, f);
  box(-6.3, 6.3, 0, 21.6, -2.1, -0.25, stone, finish.conglomerate);
  box(-6.3, 6.3, 7.8, 21.6, -0.27, 0.19, stone, finish.conglomerate);
  gable(6.25, 21.6, 5.45, 0.2);
  for (const u of [-1.31, 0, 1.31]) arch(u, 22, u ? 23.05 : 24, 0.45, 0.25, 0.13);
  for (const y of [7.85, 10.45, 21.5]) box(-6.4, 6.4, y, y + 0.24, -0.3, 0.6, trim, finish.granite);
  for (let i = -3; i <= 3; i++) arch(i * 1.68, 8.14, 9.29, 0.7, 0.3, 0.12, 0);
  for (const u of [-3.98, 0, 3.98]) {
    const r = u ? 1.18 : 1.8;
    const top = u ? 4.78 : 5.16;
    arch(u, landing, top, r, 0.01, 0.34, 0x282427);
    arch(u, landing, top, r + 0.36, 0.26, 0.19, 0);
    for (const s of [-1, 1]) {
      const x = u + s * (r + 0.16);
      box(x - 0.185, x + 0.185, landing, top - 0.21, 0.3, 0.68, ashlar, finish.granite);
      for (const y of [landing, top - 0.24])
        box(x - 0.26, x + 0.26, y, y + 0.24, 0.24, 0.77, trim, finish.granite);
      const a = u + s * (r * 0.41);
      box(a - r * 0.398, a + r * 0.398, landing, top - 0.09, 0.015, 0.078, 0x532e20, finish.wood);
      for (let j = 0; j < 3; j++) {
        const y = landing + 0.14 + (j * (top - landing - 0.2)) / 3;
        box(a - r * 0.312, a + r * 0.312, y, y + 0.74, 0.079, 0.105, 0x6c4130, finish.wood);
      }
      box(
        u + s * 0.13 - 0.025,
        u + s * 0.13 + 0.025,
        2.58,
        3.11,
        0.105,
        0.17,
        0xb99a5a,
        finish.metal,
      );
    }
    for (let i = 1; i < 12; i++) {
      const a = (i * Math.PI) / 12;
      batch.quad(
        at(u - 0.022, top, 0.08),
        at(u + 0.022, top, 0.08),
        at(u + r * Math.cos(a) + 0.022, top + r * Math.sin(a), 0.08),
        at(u + r * Math.cos(a) - 0.022, top + r * Math.sin(a), 0.08),
        ashlar,
      );
    }
  }
  gable(2.45, 7.24, 2.09, 0.59);
  box(-2.49, 2.49, 7.07, 7.26, 0.11, 0.64, trim, finish.granite);
  // Recessed roundel with twelve satellite lights and a quatrefoil centre.
  const y = 15.82;
  arch(0, 10.72, y, 4.25, 0.34, 0.34, 0);
  arc(0, y, 4.11, 4.11, 0.24, stone, true);
  arc(0, y, 4.16, 0.21, 0.41, trim, true);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const x = 2.96 * Math.sin(a),
      v = y + 2.96 * Math.cos(a);
    arc(x, v, 0.69, 0.69, 0.27, glass, true);
    arc(x, v, 0.8, 0.12, 0.39, ashlar, true);
  }
  arc(0, y, 2.06, 0.18, 0.44, trim, true);
  for (const s of [-1, 1])
    for (const [x, h] of [
      [0, s * 0.91],
      [s * 0.91, 0],
    ]) {
      arc(x, y + h, 0.7, 0.7, 0.29, glass, true);
      arc(x, y + h, 0.82, 0.13, 0.42, trim, true);
    }
  arc(0, y, 0.82, 0.82, 0.45, glass, true);
  arc(0, y, 0.85, 0.1, 0.5, trim, true);
  box(-0.084, 0.084, 26.93, 28.28, 0.07, 0.28, ashlar, finish.granite);
  box(-0.5, 0.5, 27.65, 27.8, 0.07, 0.28, ashlar, finish.granite);
}

function stairs(batch: Batch, f: Frame) {
  const { box } = f;
  box(-6.72, 6.72, -0.6, landing, -1.25, edge, ashlar, finish.granite);
  for (let i = 0; i < steps; i++) {
    const d = edge + i * tread,
      y = stepTop(i + 1);
    box(-6.72, 6.72, -0.6, y, d, d + tread, ashlar, finish.granite);
    box(-6.72, 6.72, y - 0.056, y, d + 0.39, d + 0.425, trim, finish.granite);
  }
  for (const side of [-1, 1]) {
    const rail = side * 6.55;
    for (let j = 0; j <= steps; j += 2) {
      const d = edge + j * tread;
      box(
        rail - 0.038,
        rail + 0.038,
        stepTop(j) - 0.19,
        stepTop(j) + 0.93,
        d - 0.037,
        d + 0.037,
        iron,
        finish.metal,
      );
    }
    const corner = (j: number, s: number, t: number) =>
      f.at(rail + 0.036 * s, stepTop(j) + 0.93 + t * 0.034, edge + j * tread);
    for (const s of [-1, 1]) {
      batch.quad(
        corner(0, s, -1),
        corner(steps, s, -1),
        corner(steps, s, 1),
        corner(0, s, 1),
        iron,
        finish.metal,
      );
      batch.quad(
        corner(0, -1, s),
        corner(steps, -1, s),
        corner(steps, 1, s),
        corner(0, 1, s),
        iron,
        finish.metal,
      );
    }
    const u = side * 6.94;
    for (let i = 0; i <= steps; i++) {
      const d = edge + i * tread;
      box(
        u - 0.22,
        u + 0.22,
        -0.58,
        stepTop(i) + 0.39,
        i ? d - tread : -0.5,
        d,
        stone,
        finish.conglomerate,
      );
      box(
        u - 0.25,
        u + 0.25,
        stepTop(i) + 0.39,
        stepTop(i) + 0.49,
        i ? d - tread : -0.5,
        d,
        trim,
        finish.granite,
      );
    }
  }
}

// Rotational sections keep the octagonal crossing and both steeples level.
function drum(batch: Batch, [x, z]: Point, segments: number, profile: [number, number, number][]) {
  for (let i = 0; i < segments; i++) {
    const a = ((i + 0.5) * Math.PI * 2) / segments;
    const { at } = frame(batch, [x, z], [x + Math.cos(a), z + Math.sin(a)], false, level);
    const corner = (y: number, r: number, s: number) =>
      at(s * r * Math.sin(Math.PI / segments), y, r * Math.cos(Math.PI / segments));
    for (let j = 1; j < profile.length; j++) {
      const [y, r] = profile[j - 1],
        [h, w, c] = profile[j];
      batch.quad(
        corner(y, r, -1),
        corner(y, r, 1),
        corner(h, w, 1),
        corner(h, w, -1),
        c,
        finish.granite,
      );
    }
  }
}
function tower(batch: Batch, center: Point) {
  const [x, z] = center;
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * (0.25 + 0.5 * i);
    const f = frame(batch, center, [x + Math.cos(a), z + Math.sin(a)], false, level);
    const { box, face } = f,
      { arc, arch } = masonry(batch, f);
    face(-3.63, 3.63, -3, 24.4, 3.63, stone, finish.conglomerate);
    for (const u of [-3.19, 3.19])
      box(u - 0.42, u + 0.42, -2, 24, 3.56, 3.94, ashlar, finish.granite);
    for (const y of [1.45, 7.6, 21.5, 24, 27.25, 39.15, 40.4, 45.55])
      box(-3.83, 3.83, y, y + 0.31, 3.48, 3.99, trim, finish.granite);
    arch(0, 11, 16.25, 1.83, 3.68, 0.31, 0);
    for (const u of [-0.72, 0.72]) arch(u, 11, 15.6, 0.56, 3.71, 0.14);
    arc(0, 17.13, 0.45, 0.45, 3.72, glass, true);
    arc(0, 17.13, 0.57, 0.14, 3.82, trim, true);
    arch(0, 3.75, 5.55, 0.53, 3.66, 0.14);
    for (let j = -3; j <= 3; j++) arch(j * 0.84, 22.63, 23.45, 0.35, 3.65, 0.07, 0);
    box(-3.6, 3.6, 24.3, 27.34, 0, 3.6, ashlar, finish.granite);
    arc(0, 25.88, 0.78, 0.78, 3.65, glass, true);
    arc(0, 25.88, 0.93, 0.19, 3.77, trim, true);
    // Leave daylight through the paired belfry openings.
    for (const u of [-2.94, 2.94])
      box(u - 0.7, u + 0.7, 27.34, 39.16, 2.27, 3.62, ashlar, finish.granite);
    box(-0.22, 0.22, 27.34, 38.1, 3.02, 3.62, trim, finish.granite);
    box(-3.6, 3.6, 37.6, 41, 2.74, 3.6, ashlar, finish.granite);
    for (const u of [-1.24, 1.24]) {
      for (let j = 0; j < 12; j++) {
        const p = (i: number, top: boolean) =>
          f.at(
            u + 1.04 * Math.cos((i * Math.PI) / 12),
            top ? 37.71 : 36.64 + 1.04 * Math.sin((i * Math.PI) / 12),
            3.6,
          );
        batch.quad(
          p(j, false),
          p(j + 1, false),
          p(j + 1, true),
          p(j, true),
          ashlar,
          finish.granite,
        );
      }
    }
    for (const u of [-1.24, 1.24]) arch(u, 27.58, 36.64, 1.04, 3.64, 0.21, 0);
    for (const u of [-1.52, 0, 1.52]) arch(u, 40.85, 44, 0.58, 3.53, 0.16, 0);
    box(-3.6, 3.6, 44.58, 46, 0, 3.6, ashlar, finish.granite);
    box(2.63, 3.66, 39.1, 46.52, 2.63, 3.66, stone, finish.granite);
    drum(
      batch,
      [x + 3.15 * (Math.cos(a) + Math.sin(a)), z + 3.15 * (Math.sin(a) - Math.cos(a))],
      4,
      [
        [46.5, 0.78, stone],
        [50.7, 0.05, trim],
      ],
    );
  }
  // Recessed bell and yoke behind the open stone screens.
  const yoke = frame(batch, center, [x + 1, z], false, level);
  yoke.box(-2.85, 2.85, 32.5, 32.92, -0.28, 0.28, iron, finish.metal);
  drum(batch, center, 12, [
    [29.7, 1.49, iron],
    [29.96, 1.49, iron],
    [30.43, 1.04, iron],
    [32.18, 0.79, iron],
    [32.63, 0.23, iron],
  ]);
  drum(batch, center, 8, [
    [45.7, 4.08, stone],
    [47.1, 3.97, stone],
    [61, 0.64, ashlar],
    [64, 0.08, trim],
  ]);
  const cross = frame(batch, center, [x + 1, z], false, level);
  cross.box(-0.085, 0.085, 63.9, 65.5, -0.085, 0.085, iron, finish.metal);
  cross.box(-0.51, 0.51, 64.8, 64.96, -0.08, 0.08, iron, finish.metal);
}

function lantern(batch: Batch) {
  const center = world(0, -44.5);
  drum(batch, center, 8, [
    [17, 9, stone],
    [26, 9, stone],
    [26.6, 9.3, trim],
    [34, 9.3, 0xe9e4d9],
    [34.6, 9.8, trim],
    [40, 2.1, slate],
    [42, 2.1, trim],
    [46, 0.07, trim],
  ]);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4;
    const [x, z] = center;
    const f = frame(batch, center, [x + Math.cos(a), z + Math.sin(a)], false, level);
    const { arc, arch } = masonry(batch, f);
    arc(0, 30.3, 2.14, 0.21, 8.68, trim, true);
    for (let j = 0; j < 6; j++)
      arc(
        Math.sin((j * Math.PI) / 3) * 1.05,
        30.3 + Math.cos((j * Math.PI) / 3) * 1.05,
        0.69,
        0.69,
        8.64,
        glass,
        true,
      );
    arc(0, 30.3, 1, 1, 8.66, glass, true);
    arch(0, 40.23, 41.27, 0.4, 1.97, 0.11);
  }
}

// The surveyed polygon also contains the attached rectory. Keep the
// perimeter, with its own brick coursing and windows on the western wing.
export const basilica: Landmark = {
  id: "mission-church",
  name: "Mission Church",
  anchor: front,
  replace: ["B030483"],
  viewDistance: 630,
  walkways: [
    [
      [
        world(-13.5, -0.2),
        world(13.5, -0.2),
        world(13.5, 13.9),
        world(-13.5, 13.9),
        world(-13.5, -0.2),
      ],
    ],
  ],
  support(x, z) {
    const u = Math.abs(across(x, z)),
      d = depth(x, z);
    if (u > 13.6 || d > edge + tread * steps || d < -1.28) return;
    if (d < 0.52 || (u > 6.5 && u < 7.16)) return null;
    if (u > 6.72) return;
    const step = Math.max(0, Math.ceil((d - edge) / tread));
    return level + stepTop(step) - grade(x, z);
  },
  asset(batch, { lots }) {
    const { ring } = lots[0];
    const f = frame(batch, front, world(1, 0), false, level);
    const { at, box } = f;
    batch.cap([ring.slice()], 17, slate, finish.granite, level);
    for (const [i, a] of ring.entries()) {
      const b = ring[(i + 1) % ring.length];
      const u = (across(...a) + across(...b)) / 2,
        d = (depth(...a) + depth(...b)) / 2;
      if (Math.abs(u) < 13.5 && d > -2) continue;
      const wall = frame(batch, a, b, false, level);
      const rectory = (u < -20 && d > -41) || u < -26;
      const span = wall.length;
      wall.face(
        0,
        span,
        -8,
        17,
        0,
        rectory ? 0x974f3c : stone,
        rectory ? finish.redBrick : finish.conglomerate,
      );
      wall.box(0, span, 16.57, 17.05, -0.17, 0.25, trim, finish.granite);
      wall.box(0, span, 1.32, 1.55, -0.05, 0.12, ashlar, finish.granite);
      if (span < 2.3) continue;
      const n = Math.max(1, Math.round(span / (rectory ? 3.15 : 4.4)));
      const { arch } = masonry(batch, wall);
      for (let j = 0; j < n; j++) {
        const x = (span * (j + 0.5)) / n;
        if (rectory) {
          for (let floor = 0; floor < 4; floor++) {
            const y = 1.84 + 3.76 * floor;
            wall.room(x - 0.68, x + 0.68, y, y + 2.27, 0.02, 0x6c7980, i * 17 + j + floor * 51);
            wall.box(x - 0.83, x + 0.83, y - 0.15, y, 0.01, 0.2, trim, finish.granite);
            wall.box(x - 0.81, x + 0.81, y + 2.27, y + 2.57, 0.01, 0.14, trim, finish.granite);
            wall.box(x - 0.035, x + 0.035, y, y + 2.27, 0.025, 0.095, ashlar, finish.granite);
          }
        } else {
          arch(x, 3, 6.34, 0.61, 0.06, 0.15);
          arch(x, 9.4, 14, 1, 0.06, 0.18);
          wall.box(x - 0.06, x + 0.06, 9.4, 14.9, 0.08, 0.17, ashlar, finish.granite);
          wall.box(x - 1, x + 1, 12.8, 12.92, 0.08, 0.17, ashlar, finish.granite);
        }
      }
    }
    for (const side of [-1, 1]) {
      batch.quad(
        at(0, 26.8, -0.26),
        at(side * 12.1, 17, -0.26),
        at(side * 12.1, 17, -58),
        at(0, 26.8, -58),
        slate,
        finish.granite,
      );
      batch.quad(
        at(side * 12.1, 17, -58),
        at(0, 26.8, -58),
        at(0, 17, -58),
        at(0, 17, -58),
        stone,
        finish.conglomerate,
      );
      tower(batch, world(side * 9.52, -3.24));
    }
    box(-0.15, 0.15, 26.74, 27, -58, -0.25, slate, finish.metal);
    entrance(batch, f);
    stairs(batch, f);
    lantern(batch);
  },
};
