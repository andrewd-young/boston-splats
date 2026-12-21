import { landing, flight } from "../streets/service.ts";
import type { Instances } from "../render/model.ts";
import { stoop, entrance } from "./stoop.ts";
import type { Batch } from "../render/geometry.ts";
import { finish, frame } from "../render/geometry.ts";
import { seed, type Wall } from "../generation/geography.ts";
import type { FrontageStyle } from "../generation/neighborhood.ts";
const iron = 0x282724;
export function frontage(batch: Batch, w: Wall, style: FrontageStyle, near?: Instances) {
  const { face, box, length, at } = frame(batch, w.a, w.b);
  if (length < 0.01) return;
  const { base, top, kind, id } = w,
    h = top - base,
    n = seed(id);
  const stone = kind === "stone",
    glass = kind === "glass";
  const wall = stone ? 0xcbb092 : glass ? 0x667684 : style.bricks[n % style.bricks.length],
    trim = stone ? 0xe0c6a2 : [0xb18a71, 0xc19f82, 0x835847][n % 3];
  const tenant = seed(id + ":" + w.a.join(","));
  const material = stone ? finish.stone : glass ? 0 : finish.brick;
  if (kind === "mass") {
    face(0, length, base, top, 0, 0x847f76, 12);
    return;
  }
  if (length < 1.65 || h < 2.4) {
    face(0, length, base, top, 0, wall, material);
    return;
  }
  const bays = Math.max(
      1,
      Math.round(length / (stone ? style.stoneBayWidth : style.bayWidth + (n % 5) * 0.16)),
    ),
    floors = Math.max(1, Math.round(h / style.floorHeight));
  const width = length / bays,
    height = h / floors;
  if (near && w.rear && length > 4.1 && floors >= 2 && floors <= 7 && tenant % 5 < 2) {
    const yaw = Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]);
    const center = Math.max(2, Math.min(length - 2, (Math.floor(bays / 2) + 0.5) * width));
    for (let k = 1; k < floors; k++) {
      const p = at(center, (k + 0.235) * height - 0.135, 0);
      near.place(landing, p, yaw);
      if (k < floors - 1) near.place(flight, p, yaw, 0xffffff, [1, height / 4, 1]);
    }
  }
  if (!near) face(0, length, base, top, 0, wall, material);
  for (let j = 0; j < floors; j++) {
    const low = base + j * height,
      high = low + height;
    for (let i = 0; i < bays; i++) {
      const shop = kind === "shop" && !j && !base,
        door = w.entry && !j && i === (n % 2 ? 0 : bays - 1);
      const left = i * width,
        right = left + width,
        mid = left + width * 0.5;
      const radius = width * (shop || glass ? 0.425 : door ? 0.23 : 0.255),
        l = mid - radius,
        r = mid + radius;
      const b = low + (door ? (shop ? 0 : 0.8) : shop ? 0.14 : height * (j ? 0.235 : 0.18)),
        t = low + height * (shop ? 0.84 : 0.775);
      const pane = [0x233039, 0x38444b, 0x243137, 0x47423b][(n + i * 7 + j * 13) % 4];
      if (!near) {
        face(l, r, b, t, 0.035, pane, finish.glass);
        continue;
      }
      face(left, l, low, high, 0, wall, material);
      face(r, right, low, high, 0, wall, material);
      if (b > low) face(l, r, low, b, 0, wall, material);
      face(l, r, t, high, 0, wall, material);
      const jamb = shop ? iron : trim;
      const jambFinish = shop ? finish.metal : finish.granite;
      box(l, l + 0.09, b, t, -0.23, 0.025, jamb, jambFinish);
      box(r - 0.09, r, b, t, -0.23, 0.025, jamb, jambFinish);
      box(l - 0.12, r + 0.12, t, t + 0.16, -0.22, 0.12, jamb, jambFinish);
      box(l - 0.1, r + 0.1, b - 0.095, b + 0.025, -0.23, 0.16, jamb, jambFinish);
      face(l + 0.09, r - 0.09, b, t, -0.195, door ? 0x372521 : pane, door ? 0 : finish.glass);
      if (!door || shop) {
        box(mid - 0.032, mid + 0.032, b, t, -0.19, -0.105, iron);
        const bar = b + (t - b) * (shop ? 0.77 : 0.5);
        box(l, r, bar - 0.04, bar + 0.04, -0.19, -0.11, iron);
      }
      if (shop) {
        box(l + 0.1, r - 0.1, b, b + 0.12, -0.16, -0.052, iron);
        if (door) {
          for (const offset of [-0.12, 0.12])
            box(
              mid + offset - 0.022,
              mid + offset + 0.022,
              b + 0.75,
              b + 1.36,
              -0.18,
              -0.018,
              0xb49a66,
            );
        }
      }
      if (door && !shop) {
        const yaw = Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]);
        near.place(entrance, at(mid, b, -0.153), yaw, 0xffffff, [
          (r - l - 0.16) / 1.4,
          (t - b) / 2.3,
          1,
        ]);
        near.place(stoop, at(mid, 0, 0), yaw, 0xffffff, [Math.min(1, width / 2.17), 1, 1]);
      }
      if (shop && tenant % 4 !== 0) {
        const fabric = [0x274439, 0x85372a, 0x25364f][tenant % 3];
        const a = left + 0.06,
          c = right - 0.06;
        const lip = t - 0.34;
        batch.quad(
          at(a, lip, 1.16),
          at(c, lip, 1.16),
          at(c, t + 0.14, 0),
          at(a, t + 0.14, 0),
          fabric,
        );
        box(a, c, lip - 0.22, lip, 1.13, 1.16, fabric);
        for (const edge of [a, c - 0.035]) {
          box(edge, edge + 0.035, lip - 0.035, lip, 0, 1.14, iron);
        }
      }
    }
  }
  if (near && w.street && !base && length > 3) {
    box(0.14, 0.225, 0, top - 0.28, 0.025, 0.112, 0x4a4239, finish.metal);
    for (let y = 0.42; y < top - 0.5; y += 2.7) box(0.118, 0.246, y, y + 0.052, 0, 0.14, iron);
  }
  if (near) {
    box(0, length, top - 0.46, top - 0.21, 0, 0.19, trim);
    box(0, length, top - 0.21, top + 0.06, -0.14, 0.34, 0x564538);
    if (floors > 1) box(0, length, base + height - 0.08, base + height + 0.092, 0, 0.11, trim);
  }
}
