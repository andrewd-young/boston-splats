import { frame, finish, type Batch } from "../render/geometry.ts";
import { seed, type Lot, type Point } from "../generation/geography.ts";
import { panelUV } from "../render/signs.ts";

const rise = 0.15,
  tread = 0.36,
  count = 7,
  landing = 1.28,
  cheek = 0.42,
  half = 7;
export const stairRun = landing + count * tread;
export function hallLevel(offset: number, depth: number) {
  if (depth < 0 || depth > stairRun || Math.abs(offset) > half) return;
  if (Math.abs(offset) > half - cheek) return null;
  return rise * Math.min(count, Math.ceil((stairRun - depth) / tread));
}

function steps(b: Batch, f: ReturnType<typeof frame>) {
  const c = f.length / 2,
    left = c - half + cheek,
    right = c + half - cheek;
  // The cheek walls close the sides and the plinth meets the landing.
  for (let i = 0; i < count; i++) {
    const d = stairRun - i * tread,
      back = i === count - 1 ? 0.45 : d - tread;
    const y = (i + 1) * rise;
    f.face(left, right, i * rise, y, d, 0xc7c5bb, finish.granite);
    b.quad(
      f.at(left, y, d),
      f.at(right, y, d),
      f.at(right, y, back),
      f.at(left, y, back),
      0xc7c5bb,
      finish.granite,
    );
  }
  for (const x of [c - half, right])
    f.box(x, x + cheek, 0, 1.46, 0, stairRun, 0xbeb9ac, finish.stone);
  for (const x of [c - 5.9, c - 2, c + 2, c + 5.9]) {
    for (const i of [0, 3, 6]) {
      const d = stairRun - (i + 0.5) * tread;
      f.box(x - 0.026, x + 0.026, i * rise, 1 + i * rise, d - 0.026, d + 0.026, 0x232622);
    }
    const p = (i: number, y: number) => f.at(x, 1 + i * rise + y, stairRun - (i + 0.5) * tread);
    b.quad(p(0, 0), p(6, 0), p(6, 0.065), p(0, 0.065), 0x252725, finish.metal);
  }
}

// Continuous bands of steel sash sit behind tall white masonry piers.
export function hall(b: Batch, { ring, top, id }: Lot, court: Point, inscription?: number) {
  const walls = ring.map((p, i) => frame(b, p, ring[(i + 1) % ring.length]));
  const distance = ({ at, length }: (typeof walls)[number]) => {
    const [x, , z] = at(length / 2, 0, 0);
    return Math.hypot(x - court[0], z + court[1]);
  };
  const front = walls.reduce((a, c) => (distance(a) < distance(c) ? a : c));
  const white = 0xeeeae2,
    metal = 0xa5b1b1,
    dark = 0x323b3c;
  b.cap([ring], top, 0x716e68);
  for (const f of walls) {
    const { face, box, length: w } = f;
    const bays = 2 * Math.round((w / 4.95 - 1) / 2) + 1;
    const pitch = (w - 1.6) / bays,
      head = top - 2.14;
    face(0, w, -0.2, top, 0, white, finish.brick);
    box(0, w, top - 0.23, top + 0.07, -0.12, 0.66, 0x687574, finish.metal);
    box(0, w, head, top - 0.23, 0, 0.42, white, finish.stone);
    box(0, w, -0.2, 1.05, 0, 0.45, 0xb8b5a9, finish.granite);
    if (f === front) {
      steps(b, f);
      if (inscription !== undefined) {
        face(w / 2 - 12, w / 2 + 12, head + 0.46, top - 0.61, 0.44, 0xffffff, 14);
        panelUV(b, inscription);
      }
    }
    for (let i = 0; i <= bays; i++) {
      const x = 0.8 + i * pitch;
      box(i ? x - 0.73 : 0, i === bays ? w : x + 0.73, 1.05, head, 0, 0.42, white, finish.brick);
      if (i === bays) continue;
      const l = x + 0.73,
        r = x + pitch - 0.73,
        m = (l + r) / 2;
      const door = f === front && Math.abs(i - (bays - 1) / 2) <= 1;
      const rows = 16,
        dy = (head - 1.05) / rows;
      for (let j = door ? 3 : 0; j < rows; j++) {
        const y = 1.05 + j * dy;
        const pane = [0x536974, 0x3b505c, 0x61727b, 0x425964][seed(id + i + ":" + j) % 4];
        face(
          l,
          r,
          y,
          y + dy,
          0.04,
          j % 4 === 3 ? 0x939f9d : pane,
          j % 4 === 3 ? finish.metal : finish.glass,
        );
        face(l, r, y, y + 0.083, 0.085, metal, finish.metal);
      }
      for (const u of [l + 0.045, m, r - 0.045])
        box(
          u - 0.057,
          u + 0.057,
          1.05 + (door ? 3 * dy : 0),
          head,
          0.05,
          0.145,
          metal,
          finish.metal,
        );
      if (door) {
        face(l, r, 1.05, 1.05 + dy * 3, 0.06, dark, finish.metal);
        for (const s of [-1, 1]) {
          const u = m + s * 0.57;
          face(u - 0.49, u + 0.49, 1.22, 3.36, 0.1, 0x253237, finish.glass);
          box(
            m + s * 0.15 - 0.025,
            m + s * 0.15 + 0.025,
            1.86,
            2.39,
            0.1,
            0.25,
            0xc4a66f,
            finish.metal,
          );
        }
        box(x - 0.1, x + 0.1, 3.2, 3.74, 0.42, 0.72, dark, finish.metal);
        face(x - 0.07, x + 0.07, 3.28, 3.65, 0.73, 0xffebbc);
      }
    }
  }
}
