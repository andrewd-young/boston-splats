import { finish, frame, type Batch } from "../render/geometry.ts";
import type { Pitch } from "../generation/pitches.ts";
import type { Point } from "../generation/geography.ts";

export function drawPitch(
  batch: Batch,
  field: Pitch,
  detail: (x: number, z: number, draw: (b: Batch) => void) => void,
) {
  const { ring, center, dx, dz, length, sport } = field;
  const first = batch.positions.length;
  batch.cap([ring], 0, 0xffffff, sport === "soccer" ? finish.soccer : finish.football);
  for (let i = first; i < batch.positions.length; i += 3) {
    const [s, t] = field.local(batch.positions[i], -batch.positions[i + 2]);
    batch.courses[i] = s;
    batch.courses[i + 1] = t;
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
  for (const side of [-1, 1]) {
    const end: Point = [center[0] + (side * dx * length) / 2, center[1] + (side * dz * length) / 2];
    const goal = frame(batch, end, [end[0] - side * dz, end[1] + side * dx]);
    const white = 0xeeeade;
    if (sport === "soccer") {
      detail(end[0], end[1], (b) => {
        const net = frame(b, end, [end[0] - side * dz, end[1] + side * dx]);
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
