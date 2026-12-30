import { grade, type Point } from "../../generation/geography.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import { frame, finish, type Batch } from "../../render/geometry.ts";
import { railing } from "../../streets/corridor.ts";
import landmarks from "../../../data/mission-hill/landmarks.json" with { type: "json" };

const site = landmarks.basilica;

const front = site.origin as Point;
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
const { landing, edge, tread, steps, riser } = site.stairs;
const stepTop = (i: number) => landing - i * riser;
type Frame = ReturnType<typeof frame>;

// A common radial profile for the voussoirs, round lights and rose tracery.
function masonry(batch: Batch, f: Frame, segments = 20) {
  const { at, box, face } = f;
  function arc(u: number, y: number, r: number, w: number, d: number, tint: number, full = false) {
    const n = full ? 2 * segments : segments;
    const pt = (i: number, s: number, v: number) =>
      at(u + Math.cos((i * Math.PI) / segments) * s, y + Math.sin((i * Math.PI) / segments) * s, v);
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

// The school shares the church roof polygon. Its projecting central bay faces
// the narrower of two paved walks. Coordinates follow the church frontage.
const {
  center: schoolCenter,
  door: schoolDoor,
  landing: schoolLanding,
  steps: schoolSteps,
  tread: schoolTread,
  fenceDepth,
  fenceRuns,
} = site.school;
const schoolTop = (i: number) => site.school.height - i * site.school.riser;

function schoolCourt(batch: Batch, f: Frame) {
  const { box } = f;
  for (const [l, r] of fenceRuns) {
    const boundary = frame(batch, world(l, fenceDepth), world(r, fenceDepth));
    // Follow grade in short runs so the masonry stays seated on the hill.
    const n = Math.ceil(boundary.length / 3);
    for (let i = 0; i < n; i++) {
      const a = (i * boundary.length) / n,
        b = ((i + 1) * boundary.length) / n;
      boundary.box(a, b, -0.3, 0.56, -0.24, 0.24, 0x9e8b78, finish.stone);
      boundary.box(a, b, 0.56, 0.68, -0.28, 0.28, trim, finish.granite);
      railing(boundary, a, b, 0, 0.68);
    }
    const gate = r < schoolCenter ? boundary.length - 0.31 : 0.31;
    boundary.box(gate - 0.3, gate + 0.3, -0.18, 1.81, -0.3, 0.3, ashlar, finish.stone);
    boundary.box(gate - 0.36, gate + 0.36, 1.81, 1.96, -0.36, 0.36, trim, finish.granite);
  }
  for (let i = 0; i <= schoolSteps; i++) {
    const end = schoolLanding + i * schoolTread;
    const start = i === 0 ? schoolDoor - 0.1 : end - schoolTread;
    box(
      schoolCenter - 1.8,
      schoolCenter + 1.8,
      -1.5,
      schoolTop(i),
      start,
      end,
      ashlar,
      finish.granite,
    );
    for (const u of [schoolCenter - 1.96, schoolCenter + 1.96])
      box(u - 0.16, u + 0.16, -1.5, schoolTop(i) + 0.42, start, end, trim, finish.granite);
  }
}

function schoolFacade(batch: Batch, wall: Frame, center: boolean) {
  const { length, at, box, face, room } = wall;
  const { arc, arch } = masonry(batch, wall, 8);
  const brick = 0xb45e49,
    cream = 0xe2d2b6;
  const mid = length / 2;
  face(0, length, -4, 1.4, 0, ashlar, finish.stone);
  face(0, length, 1.4, 17, 0, brick, finish.redBrick);
  for (const y of [6, 10.6, 15.9, 16.8])
    box(0, length, y, y + 0.21, -0.02, 0.2, cream, finish.granite);
  if (center) {
    box(0, mid - 1.68, 1.4, 1.61, -0.02, 0.2, cream, finish.granite);
    box(mid + 1.68, length, 1.4, 1.61, -0.02, 0.2, cream, finish.granite);
  } else box(0, length, 1.4, 1.61, -0.02, 0.2, cream, finish.granite);
  for (let x = 0.28; x < length; x += 0.55)
    box(x - 0.11, x + 0.11, 16.36, 16.8, 0, 0.16, trim, finish.granite);

  // Two groups of four lights per wing and a narrower triple over the entry.
  const groups = center ? 1 : 2,
    lights = center ? 3 : 4;
  for (let i = 0; i <= groups; i++) {
    const u = 0.29 + ((length - 0.58) * i) / groups;
    box(u - 0.29, u + 0.29, 1.4, 16.8, 0, 0.13, cream, finish.granite);
    for (let j = 0; j < 15; j++)
      face(u - 0.115, u + 0.115, 1.96 + j, 2.2 + j, 0.14, brick, finish.redBrick);
  }
  for (let i = 0; i < groups; i++) {
    const axis = (length * (i + 0.5)) / groups;
    for (let j = 0; j < lights; j++) {
      const u = axis + (j - (lights - 1) / 2) * (center ? 1.46 : 1.81);
      if (!center) room(u - 0.44, u + 0.44, -0.45, 0.98, 0.04, glass, i * 4 + j, "dark");
      for (let floor = center ? 1 : 0; floor < 3; floor++) {
        const low = 1.95 + floor * 4.6,
          high = low + 2.8;
        const rounded = center || floor === 2;
        const w = rounded ? 0.22 : 0.12;
        room(u - 0.49, u + 0.49, low, high, 0.04, 0x6c7980, floor * 17 + i * 4 + j, "office");
        arc(u, high, 0.49, 0.49, 0.04, glass);
        arc(u, high, 0.49 + w, w, 0.16, cream);
        for (const s of [-1, 1]) {
          const x = u + s * (0.49 + w * 0.5);
          if (rounded) box(x - w / 2, x + w / 2, low, high, 0, 0.16, cream, finish.granite);
          box(x - 0.16, x + 0.16, high - 0.08, high + 0.06, 0, 0.19, trim, finish.granite);
        }
        for (const y of [low + 1.44, high])
          box(u - 0.5, u + 0.5, y - 0.035, y + 0.035, 0.04, 0.1, iron, finish.metal);
        box(u - 0.72, u + 0.72, low - 0.14, low, 0, 0.24, trim, finish.granite);
      }
    }
  }
  if (!center) return;
  arch(mid, schoolTop(0), 3.32, 1.36, 0.04, 0.32);
  for (const s of [-1, 1]) {
    const x = mid + s * 0.65;
    box(x - 0.64, x + 0.64, schoolTop(0), 3.26, 0.06, 0.14, 0x503729, finish.wood);
    room(x - 0.5, x + 0.5, 1.48, 3.08, 0.15, glass, 15, "dark");
  }
  for (const d of [-0.65, 0.03]) {
    const peak = at(mid, 20.7, d);
    batch.quad(at(0, 17, d), at(length, 17, d), peak, peak, brick, finish.redBrick, 0, length);
  }
  for (const x of [0, length]) {
    batch.quad(
      at(x, 17, 0.13),
      at(mid, 20.7, 0.13),
      at(mid, 21, 0.13),
      at(x, 17.3, 0.13),
      cream,
      finish.granite,
    );
    batch.quad(
      at(x, 17.3, 0.13),
      at(mid, 21, 0.13),
      at(mid, 21, -0.65),
      at(x, 17.3, -0.65),
      trim,
      finish.granite,
    );
  }
  arch(mid, 17.12, 18.5, 0.5, 0.09, 0.19);
  box(mid - 0.07, mid + 0.07, 20.8, 21.93, -0.1, 0.06, ashlar, finish.granite);
  box(mid - 0.38, mid + 0.38, 21.49, 21.63, -0.1, 0.06, ashlar, finish.granite);
}

// The surveyed polygon also contains the attached rectory and school.
export const basilica: Landmark = {
  ...site.identity,
  anchor: front,
  viewDistance: site.viewDistance,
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
    const along = across(x, z),
      u = Math.abs(along),
      d = depth(x, z);
    if (Math.abs(d - fenceDepth) <= 0.3) {
      for (const [a, b] of fenceRuns) if (along >= a && along <= b) return null;
    }
    const delta = Math.abs(along - schoolCenter);
    if (delta <= 2.12 && d >= schoolDoor && d <= schoolLanding + schoolSteps * schoolTread) {
      if (delta > 1.8 || d < schoolDoor + 0.19) return null;
      return (
        level + schoolTop(Math.max(0, Math.ceil((d - schoolLanding) / schoolTread))) - grade(x, z)
      );
    }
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
    schoolCourt(batch, f);
    batch.cap([ring.slice()], 17, slate, finish.granite, level);
    for (const [i, a] of ring.entries()) {
      const b = ring[(i + 1) % ring.length];
      const u = (across(...a) + across(...b)) / 2,
        d = (depth(...a) + depth(...b)) / 2;
      if (Math.abs(u) < 13.5 && d > -2) continue;
      const wall = frame(batch, a, b, false, level);
      if (
        u > site.school.left &&
        u < site.school.right &&
        d > site.school.back &&
        wall.length > 5
      ) {
        schoolFacade(batch, wall, Math.abs(u - schoolCenter) < 1);
        continue;
      }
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
