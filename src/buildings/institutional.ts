import { finish, frame } from "../render/geometry.ts";
import { seed } from "../generation/geography.ts";
import type { FrontageBuilder } from "../generation/neighborhood.ts";

type Masonry = {
  brick: number;
  trim: number;
  sash: number;
  pitch: number;
  storey: number;
  arches?: string[];
  verticalBays?: string[];
  red?: string[];
  redBrick?: number;
};

// Brick piers project past the steel sash. Each upper bay has its own
// spandrel, transom and interior, including at the distant detail level.
export function institutional(style: Masonry): FrontageBuilder {
  return (batch, w, near) => {
    const { trim, sash, pitch, storey } = style;
    const { id, base, top } = w;
    const red = style.red?.includes(id);
    const clay = red ? (style.redBrick ?? style.brick) : style.brick;
    const kind = red ? finish.redBrick : finish.brick;
    const { face, at, box, length, room } = frame(batch, w.a, w.b, true);
    if (length < 0.01) return;
    const height = top - base;
    if (length < 2.25 || height < 3) {
      face(0, length, base, top, 0, clay, kind);
      return;
    }
    const vertical = style.verticalBays?.includes(id);
    const bays = Math.max(1, Math.round(length / (vertical ? pitch * 0.68 : pitch))),
      width = length / bays;
    const rows = Math.max(1, Math.round(height / storey));
    const step = (height - 0.58) / rows;
    const arched = style.arches?.includes(id) && rows >= 4 && !base;
    const first = arched ? 2 : 1;
    const key = seed(id + ":" + w.a.join(","));
    face(0, length, base - 0.04, top, -0.23, clay, kind);
    box(0, length, top - 0.58, top, -0.24, 0.17, trim, finish.granite);
    box(0, length, top - 0.07, top + 0.09, -0.16, 0.24, sash, finish.metal);
    for (let i = 0; i < bays; i++) {
      const x = i * width,
        m = x + width * 0.5;
      const entry = w.entry && i === Math.floor(bays / 2) && !base;
      const pier = vertical && !entry ? 0.29 : 0.17;
      const l = x + pier * width,
        r = x + (1 - pier) * width;
      box(x, l, base, top - 0.58, -0.23, 0.04, clay, kind);
      box(r, x + width, base, top - 0.58, -0.23, 0.04, clay, kind);
      for (let j = 0; j < rows; j += j ? 1 : first) {
        const door = entry && !j;
        const low = base + j * step,
          high = low + (j ? 1 : first) * step;
        const sill = low + (door ? 0 : 0.76);
        const head = high - 0.44;
        if (vertical && j) face(l, r, low, sill, -0.12, sash, finish.metal);
        else if (!door)
          box(l, r, low, sill, -0.22, 0.025, !j ? trim : clay, !j ? finish.granite : kind);
        if (vertical && j < rows - 1) face(l, r, head, high, -0.12, sash, finish.metal);
        else box(l, r, head, high, -0.22, 0.035, clay, kind);
        room(l, r, sill, head, -0.18, 0x344447, key + i * 11 + j * 23);
        const rail = door ? 2.54 : head - 0.62;
        for (const y of [sill, rail, head - 0.055])
          face(l, r, y, y + 0.055, -0.109, sash, finish.metal);
        for (const u of vertical && !door ? [l, r - 0.07] : [l, m - 0.035, r - 0.07]) {
          if (near) box(u, u + 0.07, sill, head, -0.18, -0.098, sash, finish.metal);
          else face(u, u + 0.07, sill, head, -0.098, sash, finish.metal);
        }
        if (arched && !j) {
          const radius = (r - l) / 2;
          const edge = (a: number, d: number) =>
            at(m + radius * Math.cos(a), head - radius + radius * Math.sin(a), d);
          for (let k = 0; k < 16; k++) {
            const a = (k * Math.PI) / 16,
              c = ((k + 1) * Math.PI) / 16;
            const crown = (a: number) => at(m + radius * Math.cos(a), head, 0.035);
            batch.quad(
              edge(a, 0.035),
              edge(c, 0.035),
              crown(c),
              crown(a),
              clay,
              kind,
              l + radius * (1 + Math.cos(a)),
              radius * (Math.cos(c) - Math.cos(a)),
            );
            batch.quad(
              edge(a, 0.035),
              edge(a, -0.18),
              edge(c, -0.18),
              edge(c, 0.035),
              trim,
              finish.granite,
            );
          }
        }
        if (door) {
          box(l - 0.36, r + 0.36, 2.66, 2.84, -0.13, 1.48, sash, finish.metal);
          box(l - 0.26, r + 0.26, 2.625, 2.66, 0.05, 1.4, 0xffe0aa, finish.illuminated);
          for (const s of [-1, 1]) {
            const u = m + s * 0.15;
            box(u - 0.018, u + 0.018, 0.78, 1.36, -0.18, -0.04, 0xcca572, finish.metal);
          }
        } else if (near && (!vertical || !j))
          box(l - 0.04, r + 0.04, sill - 0.085, sill + 0.018, -0.2, 0.139, trim, finish.granite);
      }
    }
  };
}
