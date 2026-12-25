import { finish, frame, type Batch } from "../render/geometry.ts";
import { hoopPost, type Pitch } from "../generation/pitches.ts";
import type { Point } from "../generation/geography.ts";

export function drawPitch(
  batch: Batch,
  field: Pitch,
  detail: (x: number, z: number, draw: (b: Batch) => void) => void,
  datum?: number,
) {
  const { ring, center, dx, dz, length, sport } = field;
  if (sport === "baseball") {
    // The mapped ring is the skinned infield. The first axis follows the first-base line.
    batch.cap([field.infield], 0, 0xffc190, finish.packed);
    const f = frame(batch, center, [center[0] + dx, center[1] + dz]);
    const home = -length / 2 + 8,
      base = home + 18.29;
    for (const x of [home, base])
      for (const z of [home, base])
        f.box(x - 0.19, x + 0.19, 0, 0.06, z - 0.19, z + 0.19, 0xf3ebd8, finish.paint);
    for (const d of [home, base]) {
      f.box(home, base, 0, 0.009, d - 0.045, d + 0.045, 0xf3ebd8, finish.paint);
      f.box(d - 0.045, d + 0.045, 0, 0.009, home, base, 0xf3ebd8, finish.paint);
    }
    return;
  }
  const soccer = sport === "soccer" || sport === "soccer_lacrosse";
  const first = batch.positions.length;
  batch.cap(
    [field.infield],
    0,
    field.ripple ? 0x39769c : sport === "basketball" ? 0x7e857a : 0xffffff,
    sport === "basketball"
      ? finish.coloredAsphalt
      : sport === "soccer_softball"
        ? finish.soccerSoftball
        : soccer
          ? finish.soccer
          : finish.football,
    datum,
  );
  for (let i = first; i < batch.positions.length; i += 3) {
    const [s, t] = field.local(batch.positions[i], -batch.positions[i + 2]);
    // A second UV interval selects the gold lacrosse overlay on the shared soccer finish.
    batch.courses[i] = sport === "soccer_lacrosse" ? s + 2 : s;
    batch.courses[i + 1] = t;
  }
  if (field.track) {
    batch.cap([ring, field.infield], 0, 0xa9acae, finish.granulatedRubber);
    const lanes = field.track.lanes;
    const offset = (t: number): Point[] =>
      field.infield.map(([x, z], i) => [x + (ring[i][0] - x) * t, z + (ring[i][1] - z) * t]);
    for (let i = 0; i <= lanes; i++) {
      const t = 0.014 + (0.972 * i) / lanes;
      batch.cap([offset(t + 0.008), offset(t - 0.008)], 0.007, 0xeee7cd, finish.paint);
    }
  }
  const iron = 0x263631;
  for (const run of field.runs) {
    const f = frame(batch, run.a, run.b);
    const count = Math.ceil(run.length / 3.2),
      span = run.length / count;
    const high = Math.abs(run.ux * dx + run.uz * dz) < 0.5 ? 5.5 : 3.05;
    for (const h of [0.13, high])
      f.box(0, run.length, h - 0.025, h + 0.025, -0.025, 0.025, iron, finish.metal);
    for (let i = 0; i <= count; i++) {
      const u = span * i;
      f.box(u - 0.036, u + 0.036, 0, high + 0.065, -0.036, 0.036, iron, finish.metal);
    }
    // Stream fine wire separately from the silhouette posts.
    for (let i = 0; i < count; i += 5) {
      const start = i * span,
        end = Math.min(i + 5, count) * span;
      const [x, , z] = f.at((start + end) / 2, 0, 0);
      detail(x, -z, (b) => {
        const mesh = frame(b, run.a, run.b);
        for (let j = 0; j < Math.ceil((end - start) / 0.13); j++) {
          const s = start + j * 0.13;
          mesh.face(s, s + 0.009, 0.12, high, 0, iron);
        }
        for (let y = 0.27; y < high; y += 0.175) mesh.face(start, end, y, y + 0.008, 0.004, iron);
      });
    }
  }
  if (sport === "basketball") {
    for (const { x, z, scale } of field.courts)
      basketball(batch, [x, z], [x + dx, z + dz], scale, field.ripple);
    return;
  }
  for (const side of [-1, 1]) {
    const end: Point = [center[0] + (side * dx * length) / 2, center[1] + (side * dz * length) / 2];
    const goal = frame(batch, end, [end[0] - side * dz, end[1] + side * dx], false, datum);
    const white = 0xeeeade;
    if (soccer || sport === "soccer_softball") {
      detail(end[0], end[1], (b) => {
        const net = frame(b, end, [end[0] - side * dz, end[1] + side * dx], false, datum);
        // Raked backs and side returns, streamed with the perimeter wire.
        for (let i = 0; i <= 48; i++) {
          const u = -3.66 + (i * 7.32) / 48;
          b.quad(
            net.at(u, 0.05, 0.82),
            net.at(u + 0.012, 0.05, 0.82),
            net.at(u + 0.012, 2.44, 0),
            net.at(u, 2.44, 0),
            white,
          );
        }
        for (let i = 1; i < 16; i++) {
          const y = (i * 2.44) / 16,
            d = 0.82 * (1 - i / 16);
          net.face(-3.66, 3.66, y, y + 0.012, d, white);
          for (const s of [-3.66, 3.66])
            b.quad(
              net.at(s, y, 0),
              net.at(s, y, d),
              net.at(s, y + 0.012, d),
              net.at(s, y + 0.012, 0),
              white,
            );
        }
      });
      for (const s of [-3.66, 3.66]) {
        goal.box(s - 0.06, s + 0.06, 0, 2.44, -0.06, 0.06, white, finish.paint);
        goal.box(s - 0.035, s + 0.035, 0, 0.07, 0, 0.82, white, finish.paint);
      }
      goal.box(-3.72, 3.72, 2.44, 2.56, -0.06, 0.06, white, finish.paint);
      goal.box(-3.69, 3.69, 0, 0.07, 0.78, 0.86, white, finish.paint);
    } else {
      goal.box(-0.09, 0.09, 0, 3.05, 0.48, 0.66, 0xe2aa29, finish.paint);
      goal.box(-0.07, 0.07, 2.93, 3.05, 0, 0.53, 0xf7d23e, finish.paint);
      goal.box(-2.88, 2.88, 2.99, 3.11, -0.06, 0.06, 0xf7d23e, finish.paint);
      for (const s of [-2.82, 2.82])
        goal.box(s - 0.05, s + 0.05, 3.1, 9, -0.05, 0.05, 0xf7d23e, finish.paint);
    }
  }
}

// Paint and hardware share the long axis of the court.
export function basketball(batch: Batch, center: Point, axis: Point, scale = 1, ripple = false) {
  const court = frame(batch, center, axis);
  const at = (u: number, y: number, d: number) => court.at(u * scale, y, d * scale);
  const box = (
    l: number,
    r: number,
    b: number,
    t: number,
    a: number,
    d: number,
    color: number,
    kind: number,
  ) => court.box(l * scale, r * scale, b, t, a * scale, d * scale, color, kind);
  const white = 0xeee9df;
  function line(l: number, r: number, a: number, b: number) {
    batch.quad(
      at(l, 0.019, a),
      at(l, 0.019, b),
      at(r, 0.019, b),
      at(r, 0.019, a),
      white,
      finish.paint,
    );
  }
  function circle(x: number, y: number, r: number, w: number, color: number) {
    const p = (i: number, d: number) =>
      at(x + Math.cos((i * Math.PI) / 16) * d, y, Math.sin((i * Math.PI) / 16) * d);
    for (let i = 0; i < 32; i++)
      batch.quad(p(i, r), p(i + 1, r), p(i + 1, r + w), p(i, r + w), color, finish.paint);
  }
  batch.quad(
    at(-15, 0.012, -8.5),
    at(-15, 0.012, 8.5),
    at(15, 0.012, 8.5),
    at(15, 0.012, -8.5),
    ripple ? 0x559fba : 0x657f77,
    finish.coloredAsphalt,
  );
  line(-0.04, 0.04, -7.5, 7.5);
  circle(0, 0.019, 1.8, 0.075, white);
  for (const side of [-1, 1]) {
    const x = side * 14;
    // Half rings open toward midcourt. The three-point arc is centred on the rim.
    const arc = (
      origin: number,
      r: number,
      width: number,
      y: number,
      color: number,
      kind: number,
    ) => {
      const p = (i: number, radius: number) => {
        const angle = Math.PI * (i / 36 - 0.5);
        return at(origin - side * radius * Math.cos(angle), y, side * radius * Math.sin(angle));
      };
      for (let i = 0; i < 36; i++)
        batch.quad(p(i, r), p(i, r + width), p(i + 1, r + width), p(i + 1, r), color, kind);
    };
    if (ripple) {
      arc(x, 5.3, 2.2, 0.014, 0x337da6, finish.coloredAsphalt);
      arc(x, 2.8, 2.5, 0.014, 0x72bace, finish.coloredAsphalt);
      batch.quad(
        at(x, 0.016, -2.45),
        at(x, 0.016, 2.45),
        at(side * 8.2, 0.016, 2.45),
        at(side * 8.2, 0.016, -2.45),
        0x255a83,
        finish.coloredAsphalt,
      );
    }
    line(-14, 14, side * 7.5 - 0.04, side * 7.5 + 0.04);
    line(x - 0.04, x + 0.04, -7.5, 7.5);
    line(side * 8.2 - 0.04, side * 8.2 + 0.04, -2.45, 2.45);
    circle(side * 8.2, 0.019, 1.8, 0.075, white);
    for (const d of [-2.45, 2.45]) line(side * 11.1 - 2.9, side * 11.1 + 2.9, d - 0.04, d + 0.04);
    box(
      side * hoopPost - 0.075,
      side * hoopPost + 0.075,
      0,
      3.4,
      -0.075,
      0.075,
      0x474d50,
      finish.metal,
    );
    box(x - 1.2, x + 1.2, 3.31, 3.43, -0.065, 0.065, 0x474d50, finish.metal);
    const board = x - side * 1.2;
    box(board - 0.045, board + 0.045, 2.92, 4.02, -0.91, 0.91, white, finish.paint);
    const face = board - side * 0.055;
    for (const y of [3.05, 3.49])
      box(face - 0.009, face + 0.009, y, y + 0.05, -0.32, 0.32, 0x2e3635, finish.paint);
    for (const d of [-0.295, 0.295])
      box(face - 0.009, face + 0.009, 3.05, 3.54, d - 0.025, d + 0.025, 0x2e3635, finish.paint);
    const hoop = board - side * 0.365;
    arc(hoop, 6, 0.075, 0.019, white, finish.paint);
    for (const d of [-6.0375, 6.0375])
      line(Math.min(x, hoop), Math.max(x, hoop), d - 0.0375, d + 0.0375);
    const rim = 0xcf4318;
    box(
      Math.min(board, hoop),
      Math.max(board, hoop),
      2.987,
      3.05,
      -0.065,
      0.065,
      rim,
      finish.metal,
    );
    circle(hoop, 3.05, 0.245, 0.041, rim);
    const cord = (i: number, y: number, r: number) =>
      at(hoop + Math.cos((i * Math.PI) / 8) * r, y, Math.sin((i * Math.PI) / 8) * r);
    for (let i = 0; i < 16; i++) {
      batch.quad(
        cord(i, 3.05, 0.28),
        cord(i + 1, 3.05, 0.28),
        cord(i + 1, 3, 0.28),
        cord(i, 3, 0.28),
        rim,
        finish.metal,
      );
      for (const sign of [-1, 1]) {
        const j = i + sign * 2;
        batch.quad(
          cord(i, 3, 0.25),
          cord(i + 0.16, 3, 0.25),
          cord(j + 0.16, 2.61, 0.17),
          cord(j, 2.61, 0.17),
          white,
        );
      }
    }
  }
}
